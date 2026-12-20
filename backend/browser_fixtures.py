"""Run only with manage.py shell in an isolated *_e2e database."""

import os
from datetime import timedelta

from django.conf import settings
from django.utils import timezone

from accounts.models import Role, User
from issues.models import Issue
from issues.services import write
from projects.models import Project, ProjectMember

if not settings.DEBUG or not settings.DATABASES["default"]["NAME"].endswith("_e2e"):
    raise RuntimeError("Browser fixtures require DEBUG=1 and a separate *_e2e database.")
owner, _ = User.objects.get_or_create(
    username="browserqa",
    defaults={
        "full_name": "Maya Chen",
        "job_title": "QA Manager",
        "email": "maya@example.org",
        "is_superuser": True,
    },
)
owner.set_password(os.environ["E2E_PASSWORD"])
owner.save()
people = [owner]
for i, name in enumerate(["Henry Lee", "Ava Martin", "James Miller", "Sara Patel"]):
    member, _ = User.objects.get_or_create(
        username="qa" + str(i), defaults={"full_name": name, "email": f"qa{i}@example.org"}
    )
    people.append(member)
titles = [
    "Checkout resets billing address on refresh",
    "Missing search results after clearing filters",
    "Invite link opens an expired session",
    "Export omits records with accented names",
    "Navigation menu overlaps on mobile",
    "Retrying a payment creates two requests",
    "CSV download uses incorrect timezone",
    "Project settings lose unsaved changes",
    "Search field ignores pasted text",
    "SSO redirects to the wrong workspace",
]
for i, name in enumerate(["Mobile app", "Payment gateway", "Customer portal"]):
    p, created = Project.objects.get_or_create(
        key=["MOB", "PAY", "WEB"][i], defaults={"name": name, "owner": owner}
    )
    if p.issues.exists():
        continue
    for m in people[1:]:
        ProjectMember.objects.get_or_create(
            project=p, user=m, role=Role.objects.get(name="QA Engineer")
        )
    for j in range(32):
        n = i * 32 + j
        status = [
            "Open",
            "In Progress",
            "Resolved",
            "Closed",
            "In Review",
            "Resolved",
            "Open",
            "Closed",
            "In Progress",
            "Open",
            "Reopened",
        ][n % 11]
        issue = write(
            owner,
            {
                "project": p,
                "title": titles[(n * 3 + i) % 10],
                "status": status,
                "priority": ["Medium", "High", "Low", "Highest", "Medium"][n % 5],
                "severity": [
                    "Major",
                    "Moderate",
                    "Minor",
                    "Moderate",
                    "Critical",
                    "Major",
                    "Minor",
                ][n % 7],
                "assignee": people[(n + i) % 5],
            },
        )
        start = timezone.now() - timedelta(days=(j * j + 3 * n + i) % 22 + 4)
        Issue.objects.filter(pk=issue.pk).update(
            created_at=start,
            resolved_at=start + timedelta(days=n % 4 + 1) if issue.resolved_at else None,
        )
