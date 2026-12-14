
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from django.core.cache import cache
from .privacy import PRIVACY_POLICY_VERSION


User = get_user_model()


class RegisterAPITests(APITestCase):

    def setUp(self):
        cache.clear()
        
        self.url = reverse("register")
        self.valid_data = {
            "username": "excursionista_prueba",
            "email": "excursionista@example.com",
            "password": "Bosque#72Luna!Roca",
            "password_confirm": "Bosque#72Luna!Roca",
            "privacy_accepted": True,
            "privacy_policy_version": PRIVACY_POLICY_VERSION,
        }

    def test_register_success(self):
        response = self.client.post(
            self.url,
            self.valid_data,
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        user = User.objects.get(username="excursionista_prueba")

        self.assertEqual(user.privacy_policy_version, PRIVACY_POLICY_VERSION)
        self.assertIsNotNone(user.privacy_accepted_at)
        self.assertTrue(user.check_password("Bosque#72Luna!Roca"))
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)
        self.assertEqual(user.email, "excursionista@example.com")
        self.assertNotIn("password", response.data)

    def test_duplicate_username(self):
        User.objects.create_user(
            username="excursionista_prueba",
            email="original@example.com",
            password="Bosque#72Luna!Roca",
        )

        response = self.client.post(
            self.url,
            self.valid_data,
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("username", response.data)

    def test_duplicate_email(self):
        User.objects.create_user(
            username="usuario_existente",
            email="excursionista@example.com",
            password="Bosque#72Luna!Roca",
        )

        response = self.client.post(
            self.url,
            self.valid_data,
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", response.data)

    def test_password_mismatch(self):
        data = {
            **self.valid_data,
            "password_confirm": "OtraClave#123",
        }

        response = self.client.post(
            self.url,
            data,
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password_confirm", response.data)

    def test_weak_password(self):
        data = {
            **self.valid_data,
            "password": "123",
            "password_confirm": "123",
        }

        response = self.client.post(
            self.url,
            data,
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password", response.data)

    def test_registration_cannot_grant_staff_privileges(self):
        data = {
            **self.valid_data,
            "is_staff": True,
            "is_superuser": True,
        }

        response = self.client.post(
            self.url,
            data,
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        user = User.objects.get(username="excursionista_prueba")

        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)

    def test_privacy_required(self):
        data = {**self.valid_data, "privacy_accepted": False}
        response = self.client.post(self.url, data, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("privacy_accepted", response.data)
        self.assertFalse(User.objects.filter(username=data["username"]).exists())

    def test_privacy_wrong_version(self):
        data = {**self.valid_data, "privacy_policy_version": "old"}
        response = self.client.post(self.url, data, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("privacy_policy_version", response.data)

    def test_privacy_missing(self):
        data = dict(self.valid_data)
        del data["privacy_accepted"]
        response = self.client.post(self.url, data, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("privacy_accepted", response.data)


class PrivacyAcceptanceTests(APITestCase):
    def test_existing_user_acceptance_is_idempotent(self):
        user = User.objects.create_user(username="privacy_test")
        url = reverse("privacy-acceptance")
        self.assertEqual(self.client.get(url).status_code, 401)
        self.client.force_authenticate(user=user)
        self.assertIsNone(self.client.get(url).data["accepted_at"])
        data = {"privacy_accepted": True, "privacy_policy_version": PRIVACY_POLICY_VERSION}
        first = self.client.post(url, data, format="json")
        self.assertEqual(first.status_code, 200)
        user.refresh_from_db()
        self.assertIsNotNone(user.privacy_accepted_at)
        self.assertEqual(user.privacy_policy_version, PRIVACY_POLICY_VERSION)
        second = self.client.post(url, data, format="json")
        self.assertEqual(second.data["accepted_at"], first.data["accepted_at"])
