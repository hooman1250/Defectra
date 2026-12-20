import re

from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers as s
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from accounts.models import Role, User
from activity.services import log
from core.api import require

from .access import allowed, people, rights, scoped
from .models import Project, ProjectMember


class ProjectSerializer(s.ModelSerializer):
    owner_name = s.CharField(source="owner.name", read_only=True)
    rights = s.SerializerMethodField()

    class Meta:
        model = Project
        exclude = ["deleted_at", "counter"]
        extra_kwargs = {
            "owner": {"required": False, "queryset": User.objects.filter(is_active=True)}
        }

    def get_rights(self, obj) -> list[str]:
        return sorted(rights(self.context["request"].user, obj))

    def validate_key(self, value):
        value = value.upper()
        if not re.fullmatch("[A-Z][A-Z0-9]{1,11}", value):
            raise ValidationError("Use 2–12 letters or digits, starting with a letter.")
        if self.instance and self.instance.key != value:
            raise ValidationError("Project keys are permanent.")
        if (
            Project.objects.filter(key=value)
            .exclude(pk=getattr(self.instance, "pk", None))
            .exists()
        ):
            raise ValidationError("Key already used.")
        return value

    def validate(self, d):
        start = d.get("start_date", getattr(self.instance, "start_date", None))
        end = d.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end < start:
            raise ValidationError({"end_date": "End date precedes start date."})
        return d


class MemberSerializer(s.ModelSerializer):
    name = s.CharField(source="user.name", read_only=True)
    role_name = s.CharField(source="role.name", read_only=True)

    class Meta:
        model = ProjectMember
        fields = ["id", "user", "name", "role", "role_name"]
        extra_kwargs = {"user": {"queryset": User.objects.filter(is_active=True)}}


def directory(users):
    return [
        {"id": u.pk, "name": u.name, "username": u.username} for u in users.order_by("username")
    ]


class Projects(viewsets.ModelViewSet):
    serializer_class = ProjectSerializer
    queryset = Project.objects.all()
    search_fields = ["name", "key", "description"]
    ordering = ["name"]
    ordering_fields = ["name", "created_at", "updated_at", "key"]
    filterset_fields = ["status", "priority", "owner"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Project.objects.none()
        q = scoped(self.request.user)
        # Prevent metadata edits from overwriting a concurrent key allocation.
        if self.action in ("partial_update", "update", "destroy"):
            return q.select_for_update(of=("self",))
        return q

    def perform_create(self, s):
        u = self.request.user
        require("projects.create" in u.rights)
        owner = s.validated_data.get("owner", u)
        require(owner == u or "projects.edit" in u.rights)
        obj = s.save(owner=owner)
        log(u, "Project created", obj, after=s.data, project=obj.pk)

    def perform_update(self, s):
        u = self.request.user
        p = s.instance
        require("projects.edit" in rights(u, p))
        if s.validated_data.get("owner", p.owner) != p.owner:
            require(u == p.owner or "projects.edit" in u.rights)
        old = self.get_serializer(p).data
        s.save()
        p.members.filter(user=p.owner).delete()
        log(u, "Project updated", p, before=old, after=s.data, project=p.pk)

    def perform_destroy(self, p):
        u = self.request.user
        require("projects.delete" in rights(u, p))
        if p.status != "Archived" or self.request.query_params.get("confirm") != p.key:
            raise ValidationError("Archive the project first and confirm its key.")
        p.deleted_at = timezone.now()
        p.save(update_fields=["deleted_at"])
        log(u, "Project deleted", p, project=p.pk)

    @extend_schema(methods=["GET"], responses=MemberSerializer(many=True))
    @action(
        detail=True,
        methods=["get", "post"],
        serializer_class=MemberSerializer,
        pagination_class=None,
        filter_backends=[],
    )
    def members(self, request, pk=None):
        p = self.get_object()
        require("members.manage" in rights(request.user, p))
        if request.method == "GET":
            return Response(
                MemberSerializer(p.members.select_related("role", "user"), many=True).data
            )
        s = MemberSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = s.validated_data["user"]
        if user == p.owner:
            raise ValidationError("Owner already has project access.")
        old = p.members.filter(user=user).values("role_id", "user_id").first()
        m, _ = p.members.update_or_create(user=user, defaults={"role": s.validated_data["role"]})
        data = MemberSerializer(m).data
        log(request.user, "Membership changed", p, before=old, after=data, project=p.pk)
        return Response(data)

    @extend_schema(parameters=[OpenApiParameter("member", str, "path")], responses={204: None})
    @action(detail=True, methods=["delete"], url_path=r"members/(?P<member>[^/.]+)")
    def remove_member(self, request, pk=None, member=None):
        p = self.get_object()
        require("members.manage" in rights(request.user, p))
        from rest_framework.generics import get_object_or_404

        m = get_object_or_404(p.members, pk=member)
        log(request.user, "Membership removed", p, before=MemberSerializer(m).data, project=p.pk)
        m.delete()
        return Response(status=204)

    @extend_schema(responses={200: dict})
    @action(detail=False)
    def directory(self, request):
        u = request.user
        require("projects.edit" in u.rights or allowed(u, "members.manage").exists())
        return Response(
            {
                "people": directory(User.objects.filter(is_active=True)),
                "roles": list(
                    Role.objects.exclude(name__in=["Admin", "Super Admin"]).values("name", "id")
                ),
            }
        )

    @extend_schema(responses={200: {"type": "array", "items": {"type": "object"}}})
    @action(detail=True)
    def people(self, request, pk=None):
        return Response(directory(people(self.get_object())))

    @extend_schema(responses={200: dict})
    @action(detail=True)
    def statistics(self, request, pk=None):
        from reports.services import readable, stats

        p = self.get_object()
        require({"analytics.view", "issues.view"} <= rights(request.user, p))
        return Response(stats(readable(request.user).filter(project=p)))
