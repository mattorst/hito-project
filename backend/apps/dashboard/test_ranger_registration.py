import hashlib
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase, Client
from django.urls import reverse
from django.utils import timezone

from apps.accounts.models import RangerInvitation


class RangerRegistrationTests(TestCase):
    def setUp(self):
        self.url = reverse("dashboard:register_ranger")
        self.token = "example-test-token-not-for-production"
        self.invite = RangerInvitation.objects.create(
            email="ranger@example.com",
            token_digest=hashlib.sha256(self.token.encode()).hexdigest(),
            expires_at=timezone.now() + timedelta(hours=1),
        )
        self.data = {
            "username": "ranger_test", "email": self.invite.email,
            "invitation": self.token, "password1": "Bosque#72Luna!Roca",
            "password2": "Bosque#72Luna!Roca",
        }

    def test_valid_invitation(self):
        response = self.client.post(self.url, {**self.data, "is_superuser": True})
        self.assertRedirects(response, reverse("dashboard:login"))
        user = get_user_model().objects.get(username="ranger_test")
        self.assertTrue(user.is_staff)
        self.assertFalse(user.is_superuser)
        self.assertTrue(user.check_password(self.data["password1"]))
        self.assertTrue(user.has_perm("incidents.change_incidentfollowup"))
        self.assertTrue(user.has_perm("rescues.change_rescue"))
        self.assertFalse(user.has_perm("accounts.change_customuser"))
        self.invite.refresh_from_db()
        self.assertIsNotNone(self.invite.used_at)
        self.assertTrue(self.client.login(username=user.username, password=self.data["password1"]))
        self.assertEqual(self.client.get(reverse("dashboard:rescues")).status_code, 200)

    def test_invalid_or_mismatched_invitation(self):
        for change in ({"invitation": "wrong"}, {"email": "other@example.com"}):
            response = self.client.post(self.url, {**self.data, **change})
            self.assertEqual(response.status_code, 200)
            self.assertContains(response, "Invitación inválida")
        self.assertFalse(get_user_model().objects.filter(username="ranger_test").exists())
        self.invite.refresh_from_db()
        self.assertIsNone(self.invite.used_at)

    def test_expired_or_used_invitation(self):
        for field, value in (("expires_at", timezone.now() - timedelta(seconds=1)), ("used_at", timezone.now())):
            self.invite.expires_at = timezone.now() + timedelta(hours=1)
            setattr(self.invite, field, value)
            self.invite.save()
            self.assertContains(self.client.post(self.url, self.data), "Invitación inválida")
        self.assertFalse(get_user_model().objects.filter(username="ranger_test").exists())

    def test_csrf_required(self):
        self.assertEqual(Client(enforce_csrf_checks=True).post(self.url, self.data).status_code, 403)

    def test_weak_password_does_not_consume_invitation(self):
        self.client.post(self.url, {**self.data, "password1": "123", "password2": "123"})
        self.invite.refresh_from_db()
        self.assertIsNone(self.invite.used_at)
        self.assertFalse(get_user_model().objects.filter(username="ranger_test").exists())
