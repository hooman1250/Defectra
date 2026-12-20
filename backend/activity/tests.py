from accounts.models import Role
from issues.tests import Fixture


class AuditTests(Fixture):
    def test_activity_and_inbox(self):
        self.create(assignee=self.viewer.pk)
        self.client.force_authenticate(self.viewer)
        self.assertEqual(self.client.get("/api/activity/").data["count"], 0)
        data = self.client.get("/api/notifications/").data["results"]
        url = "/api/notifications/" + data[0]["id"] + "/"
        self.assertEqual(self.client.patch(url, {"read": True}).status_code, 200)
        self.member.role = Role.objects.get(name="QA Manager")
        self.member.save()
        self.assertEqual(self.client.get("/api/activity/").data["count"], 1)
        self.member.delete()
        self.assertEqual(self.client.get("/api/notifications/").data["count"], 0)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.patch(url, {"read": False}).status_code, 404)
        self.assertEqual(self.client.get("/api/activity/").data["count"], 0)

    def test_new_role(self):
        data = {"name": "Triage", "permissions": ["issues.view", "issues.comment", "projects.view"]}
        r = self.client.post("/api/roles/", data, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(self.client.post("/api/teams/", {"name": "Quality"}).status_code, 201)
        self.member.role_id = r.data["id"]
        self.member.save()
        self.create()
        self.client.force_authenticate(self.viewer)
        self.assertEqual(
            self.client.post(self.detail + "comments/", {"body": "Seen on iOS"}).status_code, 201
        )
        self.assertEqual(self.client.patch(self.detail, {"title": "Change"}).status_code, 403)
        self.assertEqual(self.client.get("/api/roles/").status_code, 403)
