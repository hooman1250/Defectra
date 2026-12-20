from issues.tests import Fixture

from .models import Dashboard


class BoardTests(Fixture):
    def setUp(self):
        super().setUp()
        self.widget = {
            "title": "Severity",
            "kind": "Bar",
            "config": {"group": "severity", "source": "bugs"},
            "x": 0,
            "y": 0,
            "w": 6,
            "h": 4,
        }
        r = self.client.post(
            "/api/dashboards/", {"name": "Release quality", "widgets": [self.widget]}, format="json"
        )
        self.assertEqual(r.status_code, 201, r.data)
        self.path = "/api/dashboards/" + r.data["id"] + "/"

    def patch(self, **kwargs):
        return self.client.patch(self.path, kwargs, format="json")

    def test_share(self):
        self.client.force_authenticate(self.viewer)
        self.assertEqual(self.client.get(self.path).status_code, 404)
        self.client.force_authenticate(self.owner)
        self.assertEqual(
            self.patch(
                version=1, published=True, visibility="Shared", grants=[{"user": self.viewer.pk}]
            ).status_code,
            200,
        )
        self.client.force_authenticate(self.viewer)
        self.assertEqual(self.client.get(self.path).status_code, 200)
        self.assertEqual(self.patch(version=2, name="Changed").status_code, 403)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(self.path).status_code, 404)

    def test_layout_version_and_copy(self):
        self.assertEqual(
            self.patch(version=1, widgets=[{**self.widget, "x": 5}]).data["widgets"][0]["x"], 5
        )
        self.assertEqual(self.patch(version=1, name="Conflict").status_code, 409)
        self.assertEqual(self.patch(version=2, widgets=[{**self.widget, "x": 9}]).status_code, 400)
        r = self.client.post(self.path + "duplicate/")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertFalse(r.data["published"])
        self.assertEqual(Dashboard.objects.count(), 2)
        self.assertEqual(self.client.delete(self.path).status_code, 204)
        self.assertEqual(self.client.get(self.path).status_code, 404)
