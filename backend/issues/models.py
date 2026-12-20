from django.db import models

from core.models import Record
from projects.models import PRIORITY, choices

DONE = ["Resolved", "Closed", "Rejected"]


class IssueLabel(models.Model):
    name = models.CharField(max_length=48, unique=True)


class Issue(Record):
    key = models.CharField(max_length=30, unique=True)
    project = models.ForeignKey("projects.Project", on_delete=models.PROTECT, related_name="issues")
    title = models.CharField(max_length=240)
    description = models.TextField(blank=True)
    type = models.CharField(
        max_length=20, choices=choices("Bug|Task|Improvement|Feature Request"), default="Bug"
    )
    status = models.CharField(
        max_length=20,
        choices=choices("Open|In Progress|In Review|Resolved|Closed|Reopened|Rejected"),
        default="Open",
    )
    priority = models.CharField(max_length=8, choices=PRIORITY, default="Medium")
    severity = models.CharField(
        max_length=12, choices=choices("Critical|Major|Moderate|Minor|Trivial"), default="Moderate"
    )
    reporter = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="reported")
    assignee = models.ForeignKey(
        "accounts.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned"
    )
    environment = models.CharField(max_length=200, blank=True)
    steps = models.TextField(blank=True)
    expected_result = models.TextField(blank=True)
    actual_result = models.TextField(blank=True)
    affected_version = models.CharField(max_length=80, blank=True)
    fixed_version = models.CharField(max_length=80, blank=True)
    labels = models.ManyToManyField(IssueLabel, blank=True)
    due_date = models.DateField(blank=True, null=True)
    resolved_at = models.DateTimeField(null=True)
    first_response_at = models.DateTimeField(null=True)
    deleted_at = models.DateTimeField(null=True)

    class Meta:
        indexes = [
            models.Index(fields=["project", "status"]),
            models.Index(fields=["project", "-created_at"]),
            models.Index(fields=["severity", "priority"]),
            models.Index(fields=["resolved_at"]),
            models.Index(fields=["due_date"]),
        ]


class IssueRecord(Record):
    issue = models.ForeignKey(Issue, on_delete=models.CASCADE, related_name="%(class)ss")
    user = models.ForeignKey("accounts.User", on_delete=models.PROTECT)

    class Meta:
        abstract = True
        ordering = ["-created_at"]


class IssueHistory(IssueRecord):
    action = models.CharField(max_length=64)
    before = models.JSONField(default=dict)
    after = models.JSONField(default=dict)


class IssueComment(IssueRecord):
    body = models.TextField()


def upload_path(instance, filename):
    return f"files/{instance.id}"


class IssueAttachment(IssueRecord):
    file = models.FileField(upload_to=upload_path)
    name = models.CharField(max_length=250)
    size = models.PositiveIntegerField()


class IssueRelation(IssueRecord):
    kind = models.CharField(max_length=24, choices=choices("Blocks|Relates to|Duplicates"))
    target = models.ForeignKey(Issue, on_delete=models.CASCADE, related_name="incoming")

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["issue", "kind", "target"], name="issue_link"),
            models.CheckConstraint(
                condition=~models.Q(issue=models.F("target")), name="no_self_link"
            ),
        ]
