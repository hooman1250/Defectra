from io import BytesIO
from uuid import uuid4

from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.core.mail import send_mail
from PIL import Image, ImageOps
from rest_framework import serializers as s

from .models import Role, Team, User


class RoleSerializer(s.ModelSerializer):
    class Meta:
        model = Role
        fields = ["id", "name", "permissions", "system"]
        read_only_fields = ["system"]


class TeamSerializer(s.ModelSerializer):
    class Meta:
        model = Team
        fields = ["id", "name"]


class Profile(s.ModelSerializer):
    rights = s.SerializerMethodField()
    image = s.ImageField(use_url=False, required=False)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "full_name",
            "email",
            "image",
            "job_title",
            "department",
            "rights",
            "is_superuser",
            "date_joined",
            "last_login",
        ]
        read_only_fields = ["username", "is_superuser", "date_joined", "last_login"]

    def get_rights(self, obj) -> list[str]:
        return sorted(obj.rights)

    def validate_image(self, file):
        if file.size > 2 * 1024**2 or file.image.format not in ("JPEG", "PNG", "WEBP"):
            raise s.ValidationError("Choose a PNG, JPEG or WebP under 2 MB.")
        if file.image.width * file.image.height > 16000000:
            raise s.ValidationError("The image must be smaller than 16 megapixels.")
        file.seek(0)
        try:
            image = ImageOps.exif_transpose(Image.open(file)).convert("RGBA")
            image.thumbnail((512, 512))
            buf = BytesIO()
            image.save(buf, format="PNG")
        except (ValueError, OSError) as exc:
            raise s.ValidationError("Invalid image file.") from exc
        return ContentFile(buf.getvalue(), name=f"{uuid4()}.png")

    def validate_email(self, email):
        if (
            User.objects.filter(email__iexact=email)
            .exclude(pk=getattr(self.instance, "pk", None))
            .exists()
        ):
            raise s.ValidationError("This email is already in use.")
        return email.lower()


class UserSerializer(Profile):
    roles = s.PrimaryKeyRelatedField(many=True, queryset=Role.objects.all(), required=False)
    password = s.CharField(write_only=True, trim_whitespace=False, required=False)
    rights = None

    class Meta(Profile.Meta):
        fields = [f for f in Profile.Meta.fields if f != "rights"] + [
            "roles",
            "teams",
            "groups",
            "is_active",
            "password",
        ]
        read_only_fields = ["is_superuser", "date_joined", "last_login"]

    def validate(self, attrs):
        pwd = attrs.get("password")
        if not self.instance and not pwd:
            raise s.ValidationError({"password": "A password is required."})
        if pwd:
            try:
                validate_password(
                    pwd,
                    self.instance or User(username=attrs.get("username"), email=attrs.get("email")),
                )
            except ValidationError as e:
                raise s.ValidationError({"password": e.messages})
        return attrs

    def create(self, data):
        roles = data.pop("roles", [])
        teams = data.pop("teams", [])
        groups = data.pop("groups", [])
        user = User.objects.create_user(**data)
        user.roles.set(roles)
        user.teams.set(teams)
        user.groups.set(groups)
        return user

    def update(self, instance, data):
        if "password" in data:
            instance.set_password(data.pop("password"))
        return super().update(instance, data)


class ResetRequest(s.Serializer):
    email = s.EmailField()

    def save(self):
        user = User.objects.filter(
            email__iexact=self.validated_data["email"], is_active=True
        ).first()
        if user and user.has_usable_password():
            token = default_token_generator.make_token(user)
            link = f"{settings.APP_URL}/reset/{user.pk}/{token}"
            send_mail(
                "Reset your Defectra password",
                f"Choose a new password within one hour.\n{link}",
                settings.DEFAULT_FROM_EMAIL,
                [user.email],
            )


class ResetConfirm(s.Serializer):
    uid = s.IntegerField()
    token = s.CharField()
    password = s.CharField(trim_whitespace=False)

    def save(self):
        d = self.validated_data
        user = User.objects.select_for_update().filter(pk=d["uid"], is_active=True).first()
        if not user or not default_token_generator.check_token(user, d["token"]):
            raise s.ValidationError("This link has expired or is invalid.")
        try:
            validate_password(d["password"], user)
        except ValidationError as e:
            raise s.ValidationError({"password": e.messages})
        user.set_password(d["password"])
        user.save(update_fields=["password"])
