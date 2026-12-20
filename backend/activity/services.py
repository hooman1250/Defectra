import json

from django.core.serializers.json import DjangoJSONEncoder

from .models import ActivityLog


def log(user, action, obj, before=None, after=None, project=None, dashboard=None):
    def clean(data):
        return json.loads(json.dumps(data or {}, cls=DjangoJSONEncoder))

    return ActivityLog.objects.create(
        user=user,
        action=action,
        target=str(getattr(obj, "key", None) or getattr(obj, "name", obj))[:200],
        target_id=str(obj.pk),
        before=clean(before),
        after=clean(after),
        project_id=project,
        dashboard_id=dashboard,
    )
