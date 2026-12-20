from django.db.models import Q
from rest_framework import serializers, viewsets

from boards.services import accessible
from projects.access import allowed

from .models import ActivityLog


class Entry(serializers.ModelSerializer):
    actor = serializers.CharField(source="user.name", read_only=True, allow_null=True)

    class Meta:
        model = ActivityLog
        fields = "__all__"


class Activity(viewsets.ReadOnlyModelViewSet):
    queryset = ActivityLog.objects.all()
    serializer_class = Entry
    search_fields = ["action", "target", "user__username", "user__full_name"]
    ordering = ["-created_at"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return ActivityLog.objects.none()
        u = self.request.user
        entries = ActivityLog.objects.select_related("user")
        if u.is_superuser:
            return entries
        scope = Q(
            project_id__in=allowed(u, "activity.view").filter(pk__in=allowed(u, "issues.view"))
        )
        if "activity.view" in u.rights:
            scope |= Q(dashboard_id__in=accessible(u).filter(owner=u))
            if "dashboards.edit" in u.rights:
                scope |= Q(dashboard_id__in=accessible(u))
            if {"users.manage", "roles.manage"} <= u.rights:
                scope |= Q(project_id=None, dashboard_id=None)
        return entries.filter(scope)
