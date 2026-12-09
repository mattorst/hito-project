import hashlib
import secrets
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.core.validators import validate_email
from django.utils import timezone

from apps.accounts.models import RangerInvitation


class Command(BaseCommand):
    help = "Genera una invitación individual de guardaparque (24 horas). Solo operadores autorizados del servidor."

    def add_arguments(self, parser):
        parser.add_argument("email")

    def handle(self, *args, **options):
        email = options["email"].strip().lower()
        try:
            validate_email(email)
        except ValidationError as exc:
            raise CommandError("Correo inválido.") from exc
        if get_user_model().objects.filter(email__iexact=email).exists():
            raise CommandError("Ya existe una cuenta con ese correo. Revísela manualmente.")
        token = secrets.token_urlsafe(32)
        RangerInvitation.objects.create(
            email=email,
            token_digest=hashlib.sha256(token.encode()).hexdigest(),
            expires_at=timezone.now() + timedelta(hours=24),
        )
        self.stdout.write("Código privado de un solo uso (24 h):")
        self.stdout.write(token)
