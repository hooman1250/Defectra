from datetime import timedelta

from django.utils import timezone

from issues.models import Issue
from issues.tests import Fixture
from projects.models import Project


class ReportTests(Fixture):
    def setUp(self):
        super().setUp()
        self.create(
            severity="Critical",
            priority="Highest",
            due_date=str(timezone.localdate() - timedelta(days=2)),
        )
        self.create(status="Closed")
        self.create(type="Task", status="In Progress")
        self.create(
            project=str(Project.objects.create(name="Hidden", key="SEC", owner=self.owner).pk)
        )
        self.client.force_authenticate(self.viewer)

    def test_stats(self):
        d = self.client.get(f"/api/projects/{self.p.id}/statistics/").data
        self.assertEqual(
            [
                d[k]
                for k in [
                    "total",
                    "critical",
                    "overdue",
                    "resolution_rate",
                    "high_priority",
                    "in_progress",
                ]
            ],
            [3, 1, 1, 33.3, 1, 1],
        )
        report = self.client.get("/api/reports/?type=Bug").data
        self.assertEqual(report["stats"]["total"], 2)
        self.assertEqual(report["resolved_day"][0]["value"], 1)
        self.assertEqual(report["project"], [{"name": "PAY", "value": 2}])

    def test_widget(self):
        def query(**kwargs):
            return self.client.post("/api/query/", kwargs, format="json")

        self.assertEqual(
            query(source="bugs", group="severity", scope={"status": "Open"}).data,
            [{"name": "Critical", "value": 1}],
        )
        self.assertEqual(
            query(filters={"priority": "Highest"}, scope={"priority": "Low"}).data[0]["value"], 0
        )
        self.assertEqual(query(metric="reporter", aggregation="distinct").data[0]["value"], 1)
        Issue.objects.filter(key="PAY-2").update(created_at=timezone.now() - timedelta(hours=2))
        for agg in ["average", "minimum", "maximum", "sum"]:
            self.assertEqual(query(metric="resolution_hours", aggregation=agg).data[0]["value"], 2)
        self.assertEqual(query(group="password").status_code, 400)
        self.client.force_authenticate(self.other)
        self.assertEqual(query().data[0]["value"], 0)

    def test_created_date_bounds_and_overview_queries(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        today = timezone.localdate()
        with CaptureQueriesContext(connection) as queries:
            report = self.client.get(f"/api/reports/?overview=true&start={today}&end={today}").data
        self.assertLessEqual(len(queries), 8)
        self.assertEqual(report["stats"]["total"], 3)
        self.assertNotIn("project", report)
        self.assertEqual(
            self.client.get(f"/api/reports/?start={today + timedelta(days=1)}").data["stats"][
                "total"
            ],
            0,
        )
