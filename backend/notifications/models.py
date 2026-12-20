from django.db import models

from core.models import Record


class Notification(Record):
    user = models.ForeignKey("accounts.User", on_delete=models.CASCADE)
    issue = models.ForeignKey("issues.Issue", on_delete=models.CASCADE)
    message = models.CharField(max_length=280)
    read = models.BooleanField(default=False)

    class Meta:
        indexes = [models.Index(fields=["user", "read", "-created_at"])]
