from django.conf import settings
from django.db import models


class NotificationRead(models.Model):
    """Per-ranger receipt; source events remain in Incident and Rescue."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    kind = models.CharField(max_length=8, choices=[('incident', 'Incidente'), ('sos', 'SOS')])
    event_id = models.PositiveBigIntegerField()
    read_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'kind', 'event_id'], name='dashboard_notification_read_unique')]
