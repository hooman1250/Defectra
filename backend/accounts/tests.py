from secrets import token_urlsafe

from django.core import mail
from rest_framework.test import APITestCase

from .models import Role, User


class AuthTests(APITestCase):
    def setUp(self):
        self.pwd = token_urlsafe(24)
        self.user = User.objects.create_user(
            username="nora", email="nora@example.org", password=self.pwd
        )
        self.client.credentials(HTTP_X_DEFECTRA="web")

    def test_rotation_and_logout(self):
        r = self.client.post("/api/auth/login/", {"username": "nora", "password": self.pwd})
        self.assertIn("access", r.data)
        self.assertNotIn("refresh", r.data)
        old = r.cookies["refresh"].value
        self.assertTrue(r.cookies["refresh"]["httponly"])
        self.assertEqual(self.client.post("/api/auth/refresh/").status_code, 200)
        current = self.client.cookies["refresh"].value
        self.client.cookies["refresh"] = old
        self.assertEqual(self.client.post("/api/auth/refresh/").status_code, 401)
        self.client.cookies["refresh"] = current
        self.assertEqual(self.client.post("/api/auth/logout/").status_code, 204)
        self.client.cookies["refresh"] = current
        self.assertEqual(self.client.post("/api/auth/refresh/").status_code, 401)

    def test_reset_once(self):
        self.client.post("/api/auth/reset/", {"email": self.user.email})
        uid, token = mail.outbox[0].body.split("/")[-2:]
        body = {"uid": uid, "token": token, "password": token_urlsafe(24)}
        self.assertEqual(self.client.post("/api/auth/confirm/", body).status_code, 204)
        self.assertEqual(self.client.post("/api/auth/confirm/", body).status_code, 400)

    def test_registration(self):
        self.assertEqual(self.client.get("/api/users/").status_code, 401)
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.get("/api/users/").status_code, 403)
        self.user.roles.add(Role.objects.get(name="Admin"))
        self.client.force_authenticate(User.objects.get(pk=self.user.pk))
        data = {
            "full_name": "Mia Reyes",
            "username": "mia",
            "email": "mia@example.org",
            "password": token_urlsafe(24),
        }
        r = self.client.post("/api/users/", data, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertTrue(User.objects.get(username="mia").check_password(data["password"]))
        self.assertNotIn("password", r.data)

    def test_password_change_invalidates_refresh(self):
        self.client.post("/api/auth/login/", {"username": "nora", "password": self.pwd})
        self.user.set_password(token_urlsafe(24))
        self.user.save()
        self.assertEqual(self.client.post("/api/auth/refresh/").status_code, 401)

    def test_avatar_conversion(self):
        from io import BytesIO
        from tempfile import TemporaryDirectory

        from django.core.files.uploadedfile import SimpleUploadedFile
        from PIL import Image

        self.client.force_authenticate(self.user)
        with TemporaryDirectory() as root, self.settings(MEDIA_ROOT=root):
            buf = BytesIO()
            Image.new("RGB", (30, 30)).save(buf, format="JPEG")
            image = SimpleUploadedFile("head.jpg", buf.getvalue(), content_type="image/jpeg")
            r = self.client.patch("/api/auth/me/", {"image": image}, format="multipart")
            self.assertEqual(r.status_code, 200, r.data)
            r = self.client.get("/api/auth/avatar/")
            self.assertEqual(r["Content-Type"], "image/png")
            self.assertTrue(b"".join(r.streaming_content).startswith(b"\x89PNG"))

    def test_group_and_inactive_sign_in(self):
        self.client.force_authenticate(
            User.objects.create_superuser(username="admin", email="lead@example.org")
        )
        group = self.client.post("/api/groups/", {"name": "Release reviewers"})
        self.assertEqual(group.status_code, 201)
        r = self.client.patch(
            f"/api/users/{self.user.pk}/",
            {"groups": [group.data["id"]], "is_active": False},
            format="json",
        )
        self.assertEqual(r.data["groups"], [group.data["id"]])
        self.client = self.client_class()
        self.client.credentials(HTTP_X_DEFECTRA="web")
        r = self.client.post("/api/auth/login/", {"username": "nora", "password": self.pwd})
        self.assertEqual(r.status_code, 401)
