from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.routers import DefaultRouter

from accounts import views as auth
from activity.views import Activity
from boards.views import Dashboards
from issues.views import Issues
from notifications.views import Alerts
from projects.views import Projects
from reports.views import Participants, Query, Reports

router = DefaultRouter()
router.register("activity", Activity)
router.register("notifications", Alerts)
router.register("dashboards", Dashboards)
router.register("projects", Projects)
router.register("issues", Issues)
router.register("users", auth.Users)
router.register("roles", auth.Roles)
router.register("teams", auth.Teams)
router.register("groups", auth.Groups)
urlpatterns = [
    path("api/participants/", Participants.as_view()),
    path("api/reports/", Reports.as_view()),
    path("api/query/", Query.as_view()),
    path("api/", include(router.urls)),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema")),
    *[
        path(f"api/auth/{route}/", view.as_view())
        for route, view in [
            ("login", auth.Login),
            ("logout", auth.Logout),
            ("refresh", auth.Refresh),
            ("reset", auth.Reset),
            ("confirm", auth.Confirm),
            ("me", auth.Me),
            ("avatar", auth.Avatar),
        ]
    ],
]
