from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils.functional import cached_property

from core.models import Record

PERMISSIONS = "users.manage roles.manage projects.create projects.view projects.edit projects.delete members.manage issues.view issues.create issues.edit issues.assign issues.delete issues.comment issues.attach issues.link dashboards.create dashboards.view dashboards.edit dashboards.delete analytics.view activity.view".split()
SCOPED = {
    p
    for p in PERMISSIONS
    if p.startswith(("projects.", "issues.", "members.", "analytics.", "activity."))
    and p != "projects.create"
}


class Permission(models.Model):
    code = models.CharField(primary_key=True, max_length=64)


class Role(Record):
    name = models.CharField(max_length=80, unique=True)
    permissions = models.ManyToManyField(Permission, blank=True)
    system = models.BooleanField(default=False)


class Team(Record):
    name = models.CharField(max_length=100, unique=True)


class User(AbstractUser):
    full_name = models.CharField(max_length=150)
    email = models.EmailField(unique=True)
    image = models.ImageField(upload_to="avatars/", blank=True)
    job_title = models.CharField(max_length=100, blank=True)
    department = models.CharField(max_length=100, blank=True)
    teams = models.ManyToManyField(Team, blank=True)
    roles = models.ManyToManyField(Role, through="UserRole", blank=True)
    REQUIRED_FIELDS = ["full_name", "email"]

    @cached_property
    def rights(self):
        if self.is_superuser:
            return set(PERMISSIONS)
        return set(Permission.objects.filter(role__user=self).values_list("code", flat=True))

    @property
    def name(self):
        return self.full_name or self.username


class UserRole(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    role = models.ForeignKey(Role, on_delete=models.CASCADE)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "role"], name="unique_user_role")]
