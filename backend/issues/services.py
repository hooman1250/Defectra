from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from activity.services import log
from core.api import require
from notifications.models import Notification
from projects.access import allowed, people, rights
from projects.models import Project

from .models import DONE, Issue, IssueHistory, IssueLabel


def visible(user):
    return Issue.objects.filter(project__in=allowed(user, "issues.view"), deleted_at=None)


def check(user, project, permission):
    require(permission in rights(user, project))
    if project.status == "Archived" or project.deleted_at:
        raise ValidationError("Restore the project before making changes.")


def event(user, issue, action, before=None, after=None):
    if action in {"Issue linked", "File attached", "Comment added"}:
        Issue.objects.filter(pk=issue.pk).update(updated_at=timezone.now())
    entry = log(user, action, issue, before, after, project=issue.project_id)
    IssueHistory.objects.create(
        issue=issue, user=user, action=action, before=entry.before, after=entry.after
    )


def snapshot(issue):
    fields = [
        "title",
        "description",
        "priority",
        "severity",
        "status",
        "type",
        "environment",
        "steps",
        "expected_result",
        "actual_result",
        "affected_version",
        "fixed_version",
        "due_date",
        "resolved_at",
        "assignee_id",
        "reporter_id",
        "project_id",
    ]
    return {
        "assignee": issue.assignee.name if issue.assignee else None,
        "reporter": issue.reporter.name,
        "project": issue.project.key,
        **{k: getattr(issue, k) for k in fields},
        "labels": sorted(x.name for x in issue.labels.all()),
    }


@transaction.atomic
def write(user, data, instance=None):
    # The project lock serializes key allocation, including concurrent creates.
    project = Project.objects.select_for_update().get(
        pk=instance.project_id if instance else data["project"].pk
    )
    require("issues.view" in rights(user, project))
    if instance:
        if not data:
            raise ValidationError("Provide at least one field.")
        issue = Issue.objects.select_for_update().get(pk=instance.pk, deleted_at=None)
        if data.pop("project", project) != project:
            raise ValidationError("Project cannot change.")
        if not data or set(data) - {"assignee"}:
            check(user, project, "issues.edit")
        before = snapshot(issue)
    else:
        check(user, project, "issues.create")
        project.counter += 1
        project.save(update_fields=["counter"])
        issue = Issue(project=project, key=f"{project.key}-{project.counter}", reporter=user)
        before = {}
    if "assignee" in data and (data["assignee"] != issue.assignee or (instance and len(data) == 1)):
        check(user, project, "issues.assign")
        if data["assignee"] and not people(project).filter(pk=data["assignee"].pk).exists():
            raise ValidationError({"assignee": "Choose a member of this project."})
    labels = data.pop("labels", None)
    for k, v in data.items():
        setattr(issue, k, v)
    if issue.status in DONE[:2]:
        issue.resolved_at = issue.resolved_at or timezone.now()
    else:
        issue.resolved_at = None
    issue.save()
    if not instance and issue.resolved_at:
        issue.resolved_at = issue.created_at
        issue.save(update_fields=["resolved_at"])
    if labels is not None:
        issue.labels.set([IssueLabel.objects.get_or_create(name=label)[0] for label in labels])
    after = snapshot(issue)
    diff = {k: v for k, v in after.items() if v != before.get(k)}
    if diff:
        action = (
            "Issue created"
            if not instance
            else "Status changed"
            if "status" in diff
            else "Issue updated"
        )
        event(user, issue, action, {k: before[k] for k in diff if k in before}, diff)
        if "assignee_id" in diff and issue.assignee:
            Notification.objects.create(
                user=issue.assignee,
                issue=issue,
                message=f"{user.name} assigned {issue.key} to you.",
            )
    return issue
