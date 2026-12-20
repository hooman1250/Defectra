from django.db.models import Prefetch, Q

from accounts.models import SCOPED, User

from .models import Project, ProjectMember


def allowed(user, permission="projects.view"):
    projects = Project.objects.filter(deleted_at=None)
    if permission in user.rights:
        return projects
    memberships = ProjectMember.objects.filter(user=user, role__permissions=permission).values(
        "project_id"
    )
    return projects.filter(Q(owner=user) | Q(pk__in=memberships))


def scoped(user):
    return (
        allowed(user)
        .select_related("owner")
        .prefetch_related(
            Prefetch(
                "members",
                queryset=ProjectMember.objects.filter(user=user)
                .select_related("role")
                .prefetch_related("role__permissions"),
                to_attr="my_memberships",
            )
        )
    )


def rights(user, project):
    if user.pk == project.owner_id:
        return SCOPED
    memberships = getattr(project, "my_memberships", None)
    if memberships is None:
        memberships = project.members.filter(user=user).select_related("role")
    return SCOPED & (user.rights | {p.code for m in memberships for p in m.role.permissions.all()})


def people(project):
    return User.objects.filter(
        Q(pk=project.owner_id) | Q(memberships__project=project), is_active=True
    ).distinct()
