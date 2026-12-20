from django.db import models

from core.models import Record
from projects.models import choices


class Dashboard(Record):
    name = models.CharField(max_length=140)
    description = models.TextField(blank=True)
    owner = models.ForeignKey("accounts.User", on_delete=models.PROTECT)
    visibility = models.CharField(
        max_length=12, choices=choices("Private|Shared|Workspace"), default="Private"
    )
    published = models.BooleanField(default=False)
    version = models.PositiveIntegerField(default=1)
    deleted_at = models.DateTimeField(null=True)


class DashboardPermission(Record):
    dashboard = models.ForeignKey(Dashboard, on_delete=models.CASCADE, related_name="grants")
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE)
    edit = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["dashboard", "user"], name="dashboard_grant")
        ]


class DashboardWidget(Record):
    dashboard = models.ForeignKey(Dashboard, on_delete=models.CASCADE, related_name="widgets")
    title = models.CharField(max_length=130)
    description = models.TextField(blank=True)
    kind = models.CharField(
        max_length=24,
        choices=choices(
            "KPI|Bar|Horizontal bar|Line|Area|Pie|Donut|Table|Number|Markdown|Progress"
        ),
    )
    config = models.JSONField(default=dict)
    x = models.PositiveSmallIntegerField()
    y = models.PositiveSmallIntegerField()
    w = models.PositiveSmallIntegerField()
    h = models.PositiveSmallIntegerField()

    class Meta:
        ordering = ["y", "x"]
