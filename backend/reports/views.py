from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics
from rest_framework import serializers as s
from rest_framework.response import Response

from issues.models import Issue

from .services import AGGREGATES, DIMENSIONS, METRICS, filtered, readable, report, series


class Filters(s.Serializer):
    project = s.UUIDField(required=False)
    start = s.DateField(required=False)
    end = s.DateField(required=False)
    status = s.ChoiceField(choices=Issue._meta.get_field("status").choices, required=False)
    severity = s.ChoiceField(choices=Issue._meta.get_field("severity").choices, required=False)
    priority = s.ChoiceField(choices=Issue._meta.get_field("priority").choices, required=False)
    type = s.ChoiceField(choices=Issue._meta.get_field("type").choices, required=False)
    reporter = s.IntegerField(required=False, min_value=1)
    assignee = s.IntegerField(required=False, min_value=1)

    def validate(self, d):
        if "end" in d and d["end"].year == 9999:
            raise s.ValidationError("Invalid end date.")
        if "start" in d and "end" in d and d["start"] > d["end"]:
            raise s.ValidationError("Invalid date range.")
        return d


class WidgetQuery(s.Serializer):
    source = s.ChoiceField(choices=["issues", "bugs"], default="issues")
    metric = s.ChoiceField(choices=METRICS, default="issues")
    aggregation = s.ChoiceField(choices=list(AGGREGATES), default="count")
    group = s.ChoiceField(choices=[""] + DIMENSIONS, default="", allow_blank=True)
    sort = s.ChoiceField(choices=["name", "ascending", "descending"], default="name")
    filters = Filters(required=False)
    scope = Filters(required=False)

    def validate(self, d):
        for key in ("source", "metric", "aggregation", "group", "sort"):
            d.setdefault(key, self.fields[key].default)
        if d["aggregation"] not in ["count", "distinct"] and not d["metric"].endswith("_hours"):
            raise s.ValidationError("Numeric aggregations require a time metric.")
        return d


class Reports(generics.GenericAPIView):
    serializer_class = Filters

    @extend_schema(parameters=[Filters, OpenApiParameter("overview", bool)], responses={200: dict})
    def get(self, request):
        s = self.get_serializer(data=request.query_params)
        s.is_valid(raise_exception=True)
        return Response(
            report(
                filtered(readable(request.user), s.validated_data),
                request.query_params.get("overview") == "true",
            )
        )


class Point(s.Serializer):
    name = s.CharField()
    value = s.FloatField()


class Participant(s.Serializer):
    id = s.IntegerField()
    name = s.CharField()
    username = s.CharField()


class Query(generics.GenericAPIView):
    queryset = Issue.objects.none()
    pagination_class = None
    filter_backends = []
    serializer_class = WidgetQuery

    @extend_schema(responses=Point(many=True))
    def post(self, request):
        s = self.get_serializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        q = readable(request.user)
        if d.pop("source") == "bugs":
            q = q.filter(type="Bug")
        q = filtered(filtered(q, d.pop("filters", {})), d.pop("scope", {}))
        return Response(series(q, **d))


class Participants(generics.GenericAPIView):
    queryset = Issue.objects.none()
    pagination_class = None
    filter_backends = []

    @extend_schema(responses=Participant(many=True))
    def get(self, request):
        from django.db.models import Q

        from accounts.models import User
        from projects.views import directory

        q = readable(request.user)
        return Response(
            directory(
                User.objects.filter(Q(pk__in=q.values("reporter")) | Q(pk__in=q.values("assignee")))
            )
        )
