from concurrent.futures import ThreadPoolExecutor

from django.db import connections
from django.test import TransactionTestCase

from accounts.models import User
from issues.services import write

from .models import Project


class KeyTests(TransactionTestCase):
    def test_concurrent_issue_keys(self):
        user = User.objects.create_user(username="lead", email="lead@example.org")
        p = Project.objects.create(owner=user, key="WEB", name="Storefront")

        def submit(n):
            try:
                owner = User.objects.get(pk=user.pk)
                return write(owner, {"project": p, "title": f"Checkout failure {n}"}).key
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=4) as pool:
            self.assertEqual(set(pool.map(submit, range(8))), {f"WEB-{i}" for i in range(1, 9)})
