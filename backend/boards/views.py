from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers as s
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.models import User
from activity.services import log
from core.api import require
from projects.views import directory
from reports.views import WidgetQuery

from .models import Dashboard, DashboardPermission, DashboardWidget
from .services import accessible, edit, manage, write


class Widget(s.ModelSerializer):
    config = WidgetQuery()

    class Meta:
        model = DashboardWidget
        fields = ["id", "title", "description", "kind", "config", "x", "y", "w", "h"]

    def validate(self, d):
        if not {"x", "y", "w", "h", "title", "kind", "config"} <= d.keys():
            raise s.ValidationError("Widget is incomplete.")
        if (
            d["x"] < 0
            or d["y"] < 0
            or d["w"] < 2
            or d["h"] < 2
            or d["x"] + d["w"] > 12
            or d["h"] > 30
            or d["y"] > 2000
        ):
            raise s.ValidationError("Widget exceeds grid bounds.")
        d["config"].pop("scope", None)
        return d


class Grant(s.ModelSerializer):
    class Meta:
        model = DashboardPermission
        fields = ["user", "edit"]


class Board(s.ModelSerializer):
    widgets = Widget(many=True, required=False, max_length=40)
    grants = Grant(many=True, required=False)
    owner_name = s.CharField(source="owner.name", read_only=True)
    can_edit = s.SerializerMethodField()
    can_manage = s.SerializerMethodField()
    can_delete = s.SerializerMethodField()

    class Meta:
        model = Dashboard
        exclude = ["deleted_at"]
        read_only_fields = ["owner"]

    def validate_grants(self, items):
        if len({g.get("user") for g in items}) != len(items) or any("user" not in g for g in items):
            raise s.ValidationError("Each user must have a single grant.")
        return items

    def get_can_manage(self, obj) -> bool:
        return manage(self.context["request"].user, obj)

    def get_can_edit(self, obj) -> bool:
        return edit(self.context["request"].user, obj)

    def get_can_delete(self, obj) -> bool:
        user = self.context["request"].user
        return obj.owner_id == user.pk or "dashboards.delete" in user.rights

    def to_representation(self, obj):
        data = super().to_representation(obj)
        if not data["can_manage"]:
            data.pop("grants", None)
        return data

    def create(self, data):
        return write(self.context["request"].user, data)

    def update(self, instance, data):
        return write(self.context["request"].user, data, instance)


class Dashboards(viewsets.ModelViewSet):
    queryset = Dashboard.objects.all()
    serializer_class = Board
    search_fields = ["name", "description"]
    ordering = ["-updated_at"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Dashboard.objects.none()
        return (
            accessible(self.request.user)
            .select_related("owner")
            .prefetch_related("grants", "widgets")
        )

    def perform_destroy(self, obj):
        u = self.request.user
        require(u.pk == obj.owner_id or "dashboards.delete" in u.rights)
        obj.deleted_at = timezone.now()
        obj.save(update_fields=["deleted_at"])
        log(u, "Dashboard deleted", obj, dashboard=obj.pk)

    @extend_schema(request=None, responses={201: Board})
    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        d = self.get_object()
        data = {
            "name": (d.name[:132] + " (copy)"),
            "description": d.description,
            "widgets": Widget(d.widgets.all(), many=True).data,
        }
        s = self.get_serializer(data=data)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(s.data, status=201)

    @extend_schema(responses={200: {"type": "array", "items": {"type": "object"}}})
    @action(detail=True)
    def people(self, request, pk=None):
        require(manage(request.user, self.get_object()))
        return Response(directory(User.objects.filter(is_active=True)))
