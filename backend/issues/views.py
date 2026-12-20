from django.db.models import Q
from django.http import FileResponse
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers as s
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.generics import get_object_or_404
from rest_framework.response import Response

from projects.access import allowed, rights

from .models import DONE, Issue, IssueAttachment, IssueComment, IssueHistory, IssueRelation
from .services import check, event, snapshot, visible, write


class Labels(s.ListField):
    child = s.CharField(max_length=48)

    def to_representation(self, data):
        return sorted(label.name for label in data.all())


class IssueSerializer(s.ModelSerializer):
    labels = Labels(required=False, max_length=40)
    reporter_name = s.CharField(source="reporter.name", read_only=True)
    assignee_name = s.CharField(source="assignee.name", read_only=True, allow_null=True)
    project_name = s.CharField(source="project.name", read_only=True)

    class Meta:
        model = Issue
        exclude = ["deleted_at"]
        read_only_fields = ["key", "reporter", "resolved_at", "first_response_at"]

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            fields["project"].queryset = allowed(request.user, "issues.view")
        return fields

    def create(self, data):
        return write(self.context["request"].user, data)

    def update(self, instance, data):
        return write(self.context["request"].user, data, instance)


class Comment(s.ModelSerializer):
    author = s.CharField(source="user.name", read_only=True)

    class Meta:
        model = IssueComment
        fields = ["id", "author", "body", "created_at"]


class History(Comment):
    class Meta:
        model = IssueHistory
        fields = ["id", "author", "action", "before", "after", "created_at"]


class Attachment(Comment):
    file = s.FileField(write_only=True)

    class Meta:
        model = IssueAttachment
        fields = ["id", "name", "size", "author", "created_at", "file"]
        read_only_fields = ["name", "size"]

    def validate_file(self, file):
        if file.size > 10 * 1024**2:
            raise ValidationError("Maximum size is 10 MB.")
        return file


INVERSE = {"Blocks": "Is blocked by", "Duplicates": "Is duplicated by", "Relates to": "Relates to"}


class Link(s.Serializer):
    key = s.CharField(max_length=30)
    kind = s.ChoiceField(choices=list(INVERSE) + ["Is blocked by", "Is duplicated by"])


class Detail(IssueSerializer):
    rights = s.SerializerMethodField()
    history = History(source="issuehistorys", many=True, read_only=True)
    comments = Comment(source="issuecomments", many=True, read_only=True)
    attachments = Attachment(source="issueattachments", many=True, read_only=True)
    links = s.SerializerMethodField()

    def get_rights(self, obj) -> list[str]:
        return (
            []
            if obj.project.status == "Archived"
            else sorted(rights(self.context["request"].user, obj.project))
        )

    def get_links(self, obj) -> list[dict]:
        relations = IssueRelation.objects.filter(
            Q(issue=obj) | Q(target=obj), target__deleted_at=None, issue__deleted_at=None
        ).select_related("target", "issue")
        return [
            {
                "id": x.pk,
                "key": x.target.key if x.issue_id == obj.id else x.issue.key,
                "kind": x.kind if x.issue_id == obj.id else INVERSE[x.kind],
            }
            for x in relations
        ]


class Issues(viewsets.ModelViewSet):
    queryset = Issue.objects.all()
    serializer_class = IssueSerializer
    lookup_field = "key"
    search_fields = ["key", "title", "description", "labels__name"]
    ordering = ["-created_at"]
    ordering_fields = [
        "created_at",
        "updated_at",
        "title",
        "status",
        "severity",
        "priority",
        "due_date",
        "key",
    ]
    filterset_fields = [
        "project",
        "type",
        "status",
        "priority",
        "severity",
        "assignee",
        "reporter",
        "labels__name",
    ]

    def filter_queryset(self, queryset):
        q = super().filter_queryset(queryset)
        rank = self.request.query_params.get("ordering", "")
        field = rank.lstrip("-")
        if field in ("priority", "severity"):
            from django.db.models import Case, When

            items = [v for v, _ in Issue._meta.get_field(field).choices]
            if field == "priority":
                items.reverse()
            if rank.startswith("-"):
                items.reverse()
            return q.order_by(
                Case(*[When(**{field: value}, then=n) for n, value in enumerate(items)]),
                "-created_at",
            )
        return q

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Issue.objects.none()
        q = (
            visible(self.request.user)
            .select_related("project", "reporter", "assignee")
            .prefetch_related("labels")
        )
        if self.request.query_params.get("overdue") == "true":
            q = q.filter(due_date__lt=timezone.localdate()).exclude(status__in=DONE)
        if self.action == "retrieve":
            q = q.prefetch_related(
                "issuecomments__user", "issuehistorys__user", "issueattachments__user"
            )
        return q

    def get_serializer_class(self):
        return Detail if self.action == "retrieve" else super().get_serializer_class()

    def perform_destroy(self, obj):
        check(self.request.user, obj.project, "issues.delete")
        obj.deleted_at = timezone.now()
        obj.save(update_fields=["deleted_at"])
        event(self.request.user, obj, "Issue deleted", before=snapshot(obj))

    @action(detail=True, methods=["post"], serializer_class=Comment)
    def comments(self, request, key=None):
        issue = self.get_object()
        check(request.user, issue.project, "issues.comment")
        s = Comment(data=request.data)
        s.is_valid(raise_exception=True)
        c = s.save(user=request.user, issue=issue)
        if request.user.pk != issue.reporter_id:
            Issue.objects.filter(pk=issue.pk, first_response_at=None).update(
                first_response_at=c.created_at
            )
        event(request.user, issue, "Comment added", after={"comment": c.pk})
        return Response(s.data, status=201)

    @action(detail=True, methods=["post"], serializer_class=Attachment)
    def attachments(self, request, key=None):
        issue = self.get_object()
        check(request.user, issue.project, "issues.attach")
        s = Attachment(data=request.data)
        s.is_valid(raise_exception=True)
        file = s.validated_data["file"]
        s.save(issue=issue, user=request.user, name=file.name[:250], size=file.size)
        event(request.user, issue, "File attached", after={"name": file.name})
        return Response(s.data, status=201)

    @extend_schema(parameters=[OpenApiParameter("file_id", str, "path")], responses={200: bytes})
    @action(detail=True, url_path=r"files/(?P<file_id>[^/.]+)")
    def download(self, request, key=None, file_id=None):
        f = get_object_or_404(self.get_object().issueattachments, pk=file_id)
        return FileResponse(
            f.file.open("rb"),
            as_attachment=True,
            filename=f.name,
            content_type="application/octet-stream",
        )

    @action(detail=True, methods=["post"], serializer_class=Link)
    def links(self, request, key=None):
        issue = self.get_object()
        check(request.user, issue.project, "issues.link")
        s = Link(data=request.data)
        s.is_valid(raise_exception=True)
        target = get_object_or_404(
            visible(request.user), key=s.validated_data["key"].upper(), project=issue.project
        )
        if target == issue:
            raise ValidationError("Cannot link an issue to itself.")
        kind = s.validated_data["kind"]
        if kind not in INVERSE:
            issue, target = target, issue
            kind = {v: k for k, v in INVERSE.items()}[kind]
        if kind == "Relates to" and issue.key > target.key:
            issue, target = target, issue
        _, created = IssueRelation.objects.get_or_create(
            issue=issue, target=target, kind=kind, defaults={"user": request.user}
        )
        if created:
            event(request.user, issue, "Issue linked", after={kind: target.key})
            event(request.user, target, "Issue linked", after={INVERSE[kind]: issue.key})
        return Response(s.data, status=201)
