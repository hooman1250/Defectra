from django.db import models

from core.models import Record


class ActivityLog(Record):
    user = models.ForeignKey("accounts.User", on_delete=models.SET_NULL, null=True)
    action = models.CharField(max_length=80)
    target = models.CharField(max_length=200)
    target_id = models.CharField(max_length=64)
    project_id = models.UUIDField(null=True, db_index=True)
    dashboard_id = models.UUIDField(null=True, db_index=True)
    before = models.JSONField(default=dict)
    after = models.JSONField(default=dict)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["-created_at"])]
