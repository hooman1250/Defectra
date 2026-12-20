from django.db import models

from core.models import Record


def choices(items):
    return [(v, v) for v in items.split("|")]


PRIORITY = choices("Lowest|Low|Medium|High|Highest")


class Project(Record):
    key = models.CharField(max_length=12, unique=True)
    name = models.CharField(max_length=140)
    description = models.TextField(blank=True)
    owner = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="owned")
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    status = models.CharField(
        max_length=16,
        choices=choices("Planned|Active|On hold|Completed|Archived"),
        default="Active",
    )
    priority = models.CharField(max_length=8, choices=PRIORITY, default="Medium")
    counter = models.PositiveIntegerField(default=0)
    deleted_at = models.DateTimeField(null=True, db_index=True)


class ProjectMember(Record):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="members")
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE, related_name="memberships")
    role = models.ForeignKey("accounts.Role", on_delete=models.PROTECT)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "project"], name="project_membership")
        ]
