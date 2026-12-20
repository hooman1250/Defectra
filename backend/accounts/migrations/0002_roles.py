from django.db import migrations

def seed(apps,schema_editor):
    Permission=apps.get_model("accounts","Permission")
    Role=apps.get_model("accounts","Role")
    codes="users.manage roles.manage projects.create projects.view projects.edit projects.delete members.manage issues.view issues.create issues.edit issues.assign issues.delete issues.comment issues.attach issues.link dashboards.create dashboards.view dashboards.edit dashboards.delete analytics.view activity.view".split()
    Permission.objects.bulk_create([Permission(code=c) for c in codes])
    viewer="projects.view issues.view analytics.view".split()
    engineer=viewer+" issues.create issues.edit issues.assign issues.comment issues.attach issues.link".split()
    manager=engineer+" issues.delete dashboards.create activity.view".split()
    for name,rights in {
        "Super Admin":codes,"Admin":codes,"Project Manager":manager+["projects.create","projects.edit","members.manage"],
        "QA Manager":manager,"QA Engineer":engineer,"Developer":engineer,"Viewer":viewer
    }.items():
        role=Role.objects.create(name=name,system=True)
        role.permissions.set(rights)

class Migration(migrations.Migration):
    dependencies=[("accounts","0001_initial")]
    operations=[migrations.RunPython(seed,migrations.RunPython.noop)]
