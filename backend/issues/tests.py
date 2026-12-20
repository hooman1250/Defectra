from tempfile import TemporaryDirectory

from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase

from accounts.models import Role, User
from projects.models import Project, ProjectMember

from .models import Issue


class Fixture(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username="leo", email="leo@example.org", is_superuser=True
        )
        self.viewer = User.objects.create_user(username="june", email="june@example.org")
        self.other = User.objects.create_user(username="maya", email="maya@example.org")
        self.client.force_authenticate(self.owner)
        self.p = Project.objects.create(owner=self.owner, name="Mobile banking", key="PAY")
        self.member = ProjectMember.objects.create(
            project=self.p, user=self.viewer, role=Role.objects.get(name="Viewer")
        )
        self.url = "/api/issues/"
        self.detail = self.url + "PAY-1/"

    def create(self, **kwargs):
        data = {
            "title": "Checkout loses cart after refresh",
            "project": str(self.p.pk),
            "labels": ["checkout"],
            **kwargs,
        }
        r = self.client.post(self.url, data, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        return r.data


class IssueTests(Fixture):
    def test_isolation(self):
        self.create()
        self.client.force_authenticate(self.other)
        for url in [self.url, "/api/projects/"]:
            self.assertEqual(self.client.get(url).data["count"], 0)
        self.assertEqual(self.client.get(self.detail).status_code, 404)
        self.client.force_authenticate(self.viewer)
        self.assertEqual(self.client.get(self.detail).status_code, 200)
        self.assertEqual(self.client.patch(self.detail, {"title": "No"}).status_code, 403)
        self.assertEqual(self.client.delete(self.detail).status_code, 403)

    def test_lifecycle(self):
        self.assertEqual(self.create(assignee=self.viewer.pk)["key"], "PAY-1")
        self.assertEqual(self.viewer.notification_set.count(), 1)
        self.client.patch(self.detail, {"status": "Resolved", "priority": "High"})
        d = self.client.get(self.detail).data
        self.assertTrue(d["resolved_at"])
        self.assertEqual(d["history"][0]["before"]["status"], "Open")
        self.assertEqual(
            self.client.patch(self.detail, {"status": "Reopened"}).data["resolved_at"], None
        )
        self.assertEqual(
            self.client.post(self.detail + "comments/", {"body": "Still reproducible"}).status_code,
            201,
        )
        self.create()
        self.client.post(self.detail + "links/", {"kind": "Duplicates", "key": "PAY-2"})
        self.assertEqual(
            self.client.get(self.url + "PAY-2/").data["links"][0]["kind"], "Is duplicated by"
        )
        self.assertEqual(self.client.delete(self.detail).status_code, 204)
        self.assertEqual(self.create()["key"], "PAY-3")

    def test_private_files(self):
        self.create()
        with TemporaryDirectory() as root, self.settings(MEDIA_ROOT=root):
            f = SimpleUploadedFile("trace.txt", b"stack trace")
            r = self.client.post(self.detail + "attachments/", {"file": f}, format="multipart")
            url = self.detail + "files/" + r.data["id"] + "/"
            self.assertEqual(b"".join(self.client.get(url).streaming_content), b"stack trace")
            self.client.force_authenticate(self.other)
            self.assertEqual(self.client.get(url).status_code, 404)

    def test_project_management(self):
        project = self.client.post("/api/projects/", {"name": "Cloud", "key": "cld"}).data
        path = "/api/projects/" + project["id"] + "/"
        self.assertEqual(project["key"], "CLD")
        self.assertEqual(
            self.client.post(
                path + "members/", {"user": self.other.pk, "role": self.member.role_id}
            ).status_code,
            200,
        )
        self.assertEqual(self.client.delete(path + "?confirm=CLD").status_code, 400)
        self.client.patch(path, {"status": "Archived"})
        self.assertEqual(self.client.delete(path + "?confirm=CLD").status_code, 204)
        self.assertEqual(self.client.get(path).status_code, 404)
        self.assertFalse(Issue.objects.exists())

    def test_access_and_sort(self):
        self.create(priority="Low", severity="Minor")
        self.create(priority="Highest", severity="Critical")
        self.assertEqual(
            self.client.get(self.url + "?ordering=priority&limit=1").data["results"][0]["key"],
            "PAY-2",
        )
        self.assertEqual(
            self.client.get(self.url + "?ordering=-severity").data["results"][0]["key"], "PAY-1"
        )
        self.client.force_authenticate(self.viewer)
        self.assertEqual(
            self.client.patch(self.detail, {"assignee": None}, format="json").status_code, 403
        )
        self.client.force_authenticate(self.other)
        r = self.client.post(
            self.url, {"project": str(self.p.id), "title": "Blocked"}, format="json"
        )
        self.assertEqual(r.status_code, 400)
        self.assertEqual(Issue.objects.count(), 2)

    def test_first_response(self):
        from datetime import timedelta

        from django.utils import timezone

        self.create()
        Issue.objects.update(created_at=timezone.now() - timedelta(hours=1))
        self.client.post(self.detail + "comments/", {"body": "Reporter follow-up"})
        self.assertIsNone(Issue.objects.get().first_response_at)
        self.member.role = Role.objects.get(name="QA Engineer")
        self.member.save()
        self.client.force_authenticate(self.viewer)
        self.client.post(self.detail + "comments/", {"body": "I can reproduce."})
        self.assertEqual(self.client.get("/api/reports/").data["stats"]["response_time_hours"], 1)
