from django.conf import settings
from django.contrib.auth.models import Group
from django.http import FileResponse, Http404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.utils import get_md5_hash_password

from activity.services import log
from core.api import GlobalAccess, require

from .models import PERMISSIONS, Role, Team, User
from .serializers import (
    Profile,
    ResetConfirm,
    ResetRequest,
    RoleSerializer,
    TeamSerializer,
    UserSerializer,
)


class Public(generics.GenericAPIView):
    def get_authenticate_header(self, request):
        return "Bearer"

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


class Access(serializers.Serializer):
    access = serializers.CharField()


header = OpenApiParameter("X-Defectra", str, "header", required=True, enum=["web"], default="web")


class Login(Public):
    serializer_class = TokenObtainPairSerializer

    @extend_schema(parameters=[header], responses=Access)
    def post(self, request):
        # Non-simple requests require a successful cross-origin preflight. No CORS is enabled.
        require(request.headers.get("X-Defectra") == "web")
        try:
            s = self.get_serializer(data=self.payload(request))
            s.is_valid(raise_exception=True)
        except TokenError as exc:
            raise InvalidToken() from exc
        response = Response({"access": s.validated_data["access"]})
        response.set_cookie(
            "refresh",
            s.validated_data["refresh"],
            max_age=604800,
            httponly=True,
            samesite="Strict",
            secure=settings.COOKIE_SECURE,
            path="/api/auth/",
        )
        response["Cache-Control"] = "no-store"
        return response

    def payload(self, request):
        return request.data


class Refresh(Login):
    throttle_scope = "session"
    serializer_class = TokenRefreshSerializer

    @extend_schema(request=None, parameters=[header], responses=Access)
    def post(self, request):
        return super().post(request)

    def payload(self, request):
        raw = request.COOKIES.get("refresh")
        if not raw:
            raise InvalidToken()
        decoded = RefreshToken(raw)
        # Serialize refresh attempts so two clients cannot consume the same token.
        record = OutstandingToken.objects.select_for_update().filter(jti=decoded["jti"]).first()
        if (
            not record
            or not record.user
            or decoded.get("hash_password") != get_md5_hash_password(record.user.password)
        ):
            raise InvalidToken()
        return {"refresh": raw}


class Logout(Public):
    throttle_scope = "session"

    @extend_schema(request=None, parameters=[header], responses={204: None})
    def post(self, request):
        require(request.headers.get("X-Defectra") == "web")
        try:
            RefreshToken(request.COOKIES.get("refresh", "")).blacklist()
        except TokenError:
            pass
        response = Response(status=204)
        response.delete_cookie("refresh", path="/api/auth/", samesite="Strict")
        return response


class Reset(Public):
    serializer_class = ResetRequest
    throttle_scope = "reset"

    @extend_schema(responses={204: None})
    def post(self, request):
        s = self.get_serializer(data=request.data)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(status=204)


class Confirm(Reset):
    serializer_class = ResetConfirm
    throttle_scope = "auth"


class Me(generics.RetrieveUpdateAPIView):
    serializer_class = Profile

    def get_object(self):
        return self.request.user


class Avatar(generics.GenericAPIView):
    @extend_schema(responses={200: bytes})
    def get(self, request):
        file = request.user.image
        if not file:
            raise Http404
        return FileResponse(file.open("rb"), content_type="image/png")


class Manage(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    permission_classes = [GlobalAccess]
    ordering = ["name"]
    search_fields = ["name"]

    def perform_create(self, serializer):
        item = serializer.save()
        log(self.request.user, item.__class__.__name__ + " created", item, after=serializer.data)

    def perform_update(self, serializer):
        old = self.get_serializer(serializer.instance).data
        item = serializer.save()
        log(
            self.request.user,
            item.__class__.__name__ + " updated",
            item,
            before=old,
            after=serializer.data,
        )


class Users(Manage):
    permission = "users.manage"
    queryset = User.objects.prefetch_related("roles", "teams", "groups")
    serializer_class = UserSerializer
    search_fields = ["username", "email", "full_name"]
    ordering = ["username"]

    def guard(self, s):
        actor = self.request.user
        if s.instance:
            require(not s.instance.is_superuser and actor.pk != s.instance.pk)
        if not actor.is_superuser:
            if "roles" in s.validated_data:
                require("roles.manage" in actor.rights)
            for role in s.validated_data.get("roles", []):
                require(role.name != "Super Admin")
                require(set(role.permissions.values_list("code", flat=True)) <= actor.rights)
            if s.instance:
                require(
                    s.instance.rights <= actor.rights
                    and not s.instance.roles.filter(name="Super Admin").exists()
                )

    def perform_create(self, s):
        self.guard(s)
        super().perform_create(s)

    def perform_update(self, s):
        self.guard(s)
        super().perform_update(s)


class Roles(Manage):
    permission = "roles.manage"
    queryset = Role.objects.prefetch_related("permissions")
    serializer_class = RoleSerializer

    def guard(self, s):
        if s.instance:
            require(s.instance.name != "Super Admin")
            if s.instance.system and "name" in s.validated_data:
                require(s.instance.name == s.validated_data["name"])
            require(
                set(s.instance.permissions.values_list("code", flat=True))
                <= self.request.user.rights
            )
        require(
            {p.code for p in s.validated_data.get("permissions", [])} <= self.request.user.rights
        )

    def perform_create(self, s):
        self.guard(s)
        super().perform_create(s)

    def perform_update(self, s):
        self.guard(s)
        super().perform_update(s)

    @extend_schema(responses={200: {"type": "array", "items": {"type": "string"}}})
    @action(detail=False)
    def catalog(self, request):
        return Response(PERMISSIONS)


class Teams(Manage):
    permission = "users.manage"
    queryset = Team.objects.all()
    serializer_class = TeamSerializer


class GroupSerializer(serializers.ModelSerializer):
    class Meta:
        model = Group
        fields = ["id", "name"]


class Groups(Manage):
    permission = "users.manage"
    queryset = Group.objects.all()
    serializer_class = GroupSerializer
