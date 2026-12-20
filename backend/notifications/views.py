from rest_framework import mixins, serializers, viewsets

from issues.services import visible

from .models import Notification


class Alert(serializers.ModelSerializer):
    key = serializers.CharField(source="issue.key", read_only=True)

    class Meta:
        model = Notification
        fields = ["id", "message", "created_at", "key", "read"]
        read_only_fields = ["message", "created_at"]


class Alerts(mixins.ListModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    queryset = Notification.objects.all()
    serializer_class = Alert
    filterset_fields = ["read"]
    ordering = ["-created_at"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Notification.objects.none()
        u = self.request.user
        return Notification.objects.filter(user=u, issue__in=visible(u)).select_related("issue")
