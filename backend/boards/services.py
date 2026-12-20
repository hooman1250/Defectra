import json

from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction
from django.db.models import Q
from rest_framework.exceptions import APIException

from activity.services import log
from core.api import require

from .models import Dashboard, DashboardPermission, DashboardWidget


class Conflict(APIException):
    status_code = 409
    default_detail = "This dashboard changed. Reload the latest version before saving."


def accessible(user):
    q = Dashboard.objects.filter(deleted_at=None)
    if "dashboards.view" in user.rights:
        return q
    shared = DashboardPermission.objects.filter(user=user)
    return q.filter(
        Q(owner=user)
        | Q(published=True, visibility="Workspace")
        | Q(published=True, visibility="Shared", id__in=shared.values("dashboard_id"))
        | Q(
            visibility__in=["Shared", "Workspace"],
            id__in=shared.filter(edit=True).values("dashboard_id"),
        )
    )


def manage(user, d):
    return user.pk == d.owner_id or "dashboards.edit" in user.rights


def edit(user, d):
    return manage(user, d) or (
        d.visibility != "Private" and any(g.user_id == user.pk and g.edit for g in d.grants.all())
    )


@transaction.atomic
def write(user, data, instance=None):
    if instance:
        board = Dashboard.objects.select_for_update().get(id=instance.id, deleted_at=None)
        require(edit(user, board))
        if data.pop("version", None) != board.version:
            raise Conflict()
        if {"grants", "published", "visibility"} & data.keys():
            require(manage(user, board))
        board.version += 1
    else:
        require("dashboards.create" in user.rights)
        data.pop("version", None)
        board = Dashboard(owner=user)
    widgets = data.pop("widgets", None)
    grants = data.pop("grants", None)
    old = {key: getattr(board, key) for key in data} if instance else {}
    new = dict(data)
    for k, v in data.items():
        setattr(board, k, v)
    board.save()
    if widgets is not None:
        old["widgets"] = list(
            board.widgets.values("title", "kind", "x", "y", "w", "h", "description", "config")
        )
        new["widgets"] = widgets
        board.widgets.all().delete()
        clean = json.loads(json.dumps(widgets, cls=DjangoJSONEncoder))
        DashboardWidget.objects.bulk_create([DashboardWidget(dashboard=board, **d) for d in clean])
    if grants is not None:
        old["grants"] = list(board.grants.values("user_id", "edit"))
        new["grants"] = [{"user_id": g["user"].pk, "edit": g.get("edit", False)} for g in grants]
        board.grants.all().delete()
        DashboardPermission.objects.bulk_create(
            [DashboardPermission(dashboard=board, **d) for d in grants]
        )
    log(
        user,
        "Dashboard modified" if instance else "Dashboard created",
        board,
        old,
        new,
        dashboard=board.pk,
    )
    return board
