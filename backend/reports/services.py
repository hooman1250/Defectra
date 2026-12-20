from datetime import datetime, time, timedelta

from django.db.models import Avg, Count, ExpressionWrapper, F, FloatField, Max, Min, Q, Sum, Value
from django.db.models.functions import Coalesce, Extract, NullIf, TruncDate
from django.utils import timezone

from issues.models import DONE
from issues.services import visible
from projects.access import allowed


def readable(user):
    return visible(user).filter(project__in=allowed(user, "analytics.view"))


def filtered(q, filters):
    for k, v in filters.items():
        field = k
        if k in {"start", "end"}:
            # UTC half-open intervals retain use of the creation timestamp index.
            field = "created_at__gte" if k == "start" else "created_at__lt"
            v = timezone.make_aware(datetime.combine(v, time.min))
            if k == "end":
                v += timedelta(days=1)
        q = q.filter(**{field: v})
    return q


def stats(q):
    def count(**kwargs):
        return Count("id", filter=Q(**kwargs))

    values = q.aggregate(
        total=Count("id"),
        open=count(status="Open"),
        in_progress=count(status="In Progress"),
        resolved=count(status="Resolved"),
        closed=count(status="Closed"),
        critical=count(severity="Critical"),
        high_priority=count(priority__in=["High", "Highest"]),
        reopened=count(status="Reopened"),
        overdue=Count("id", filter=Q(due_date__lt=timezone.localdate()) & ~Q(status__in=DONE)),
        resolution_time=Avg(F("resolved_at") - F("created_at")),
        response_time=Avg(F("first_response_at") - F("created_at")),
    )
    for name in ["resolution_time", "response_time"]:
        duration = values.pop(name)
        values[name + "_hours"] = (
            round(duration.total_seconds() / 3600, 2) if duration is not None else None
        )
    values["resolution_rate"] = round(
        100 * (values["resolved"] + values["closed"]) / (values["total"] or 1), 1
    )
    return values


AGGREGATES = {
    "count": Count,
    "sum": Sum,
    "average": Avg,
    "minimum": Min,
    "maximum": Max,
    "distinct": Count,
}
DIMENSIONS = [
    "status",
    "severity",
    "priority",
    "type",
    "project",
    "assignee",
    "reporter",
    "created_day",
    "resolved_day",
]
METRICS = [
    "issues",
    "assignee",
    "reporter",
    "project",
    "resolution_hours",
    "response_hours",
    "resolved_percent",
]


def measure(metric, aggregation):
    if metric == "resolved_percent":
        return ExpressionWrapper(
            100.0 * Count("id", filter=Q(status__in=DONE[:2])) / NullIf(Count("id"), 0),
            output_field=FloatField(),
        )
    field = {
        "issues": "id",
        "resolution_hours": "resolved_at",
        "response_hours": "first_response_at",
    }.get(metric, metric)
    if metric.endswith("_hours"):
        field = Extract(F(field) - F("created_at"), "epoch") / 3600.0
    return AGGREGATES[aggregation](
        field, **({"distinct": True} if aggregation == "distinct" else {})
    )


def series(q, group, metric="issues", aggregation="count", sort="name"):
    agg = measure(metric, aggregation)
    if not group:
        return [{"name": "Total", "value": round(q.aggregate(value=agg)["value"] or 0, 2)}]
    if group.endswith("_day"):
        field = group.split("_")[0] + "_at"
        q = q.filter(**{field + "__isnull": False})
        dimension = TruncDate(field)
    elif group in ["assignee", "reporter"]:
        dimension = Coalesce(
            NullIf(F(group + "__full_name"), Value("")),
            F(group + "__username"),
            Value("Unassigned"),
        )
    elif group == "project":
        dimension = F("project__key")
    else:
        dimension = F(group)
    ordering = {"ascending": "value", "descending": "-value", "name": "name"}[sort]
    rows = q.values(name=dimension).annotate(value=agg).order_by(ordering, "name")
    return [{"name": str(r["name"]), "value": round(r["value"] or 0, 2)} for r in rows]


def report(q, overview=False):
    groups = ["status", "created_day", "resolved_day"] if overview else DIMENSIONS
    return {"stats": stats(q), **{g: series(q, g) for g in groups}}
