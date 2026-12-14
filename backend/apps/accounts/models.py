from django.contrib.auth.models import AbstractUser
from django.db import models

class CustomUser(AbstractUser):
    """
    Modelo de usuario del proyecto Hito.

    Actualmente no agrega campos adicionales.
    Se define desde el inicio para permitir
    extenderlo sin migraciones complejas en el futuro.
    """

    privacy_policy_version = models.CharField(max_length=32, blank=True, default="")
    privacy_accepted_at = models.DateTimeField(null=True, blank=True, editable=False)

class RangerInvitation(models.Model):
    email = models.EmailField()
    token_digest = models.CharField(max_length=64, unique=True, editable=False)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True, editable=False)

    def __str__(self):
        return self.email
