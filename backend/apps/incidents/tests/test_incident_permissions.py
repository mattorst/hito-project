
from datetime import time, timedelta
from decimal import Decimal

from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import CustomUser
from apps.incidents.models import Incident, IncidentType
from apps.parks.models import Park, Trail
from apps.trekkings.models import Trekking, TrekkingStatus


from apps.incidents.models_followup import (
    IncidentFollowUp,
    IncidentReviewStatus,
)


class IncidentAPIPermissionTests(TestCase):

    def setUp(self):
        self.owner = CustomUser.objects.create_user(
            username="incident_owner",
            password="password123",
        )

        self.other_user = CustomUser.objects.create_user(
            username="incident_other",
            password="password123",
        )

        self.park = Park.objects.create(
            name="Parque de Prueba",
            description="Parque para pruebas de permisos",
            latitude=Decimal("-35.440270"),
            longitude=Decimal("-71.639506"),
            default_return_time=time(18, 0),
        )

        self.trail = Trail.objects.create(
            park=self.park,
            name="Sendero de Prueba",
            distance_km=8.5,
            estimated_duration=timedelta(hours=3),
            max_altitude=1200.0,
        )

        now = timezone.now()

        self.trekking = Trekking.objects.create(
            user=self.owner,
            trail=self.trail,
            status=TrekkingStatus.IN_PROGRESS,
            started_at=now - timedelta(hours=1),
            estimated_return_time=now + timedelta(hours=2),
            tracking_enabled=True,
        )

        self.client = APIClient()
        self.url = reverse("incident-create")

        self.payload = {
            "trekking": self.trekking.pk,
            "incident_type": IncidentType.choices[0][0],
            "description": "Incidente de prueba de permisos.",
            "latitude": "-35.440270",
            "longitude": "-71.639506",
            "registered_at": now.isoformat(),
        }

    def test_owner_can_create_incident(self):
        self.client.force_authenticate(user=self.owner)

        response = self.client.post(
            self.url,
            self.payload,
            format="multipart",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(Incident.objects.count(), 1)
        self.assertEqual(
            Incident.objects.first().trekking_id,
            self.trekking.pk,
        )

    def test_other_user_cannot_create_incident(self):
        self.client.force_authenticate(user=self.other_user)

        response = self.client.post(
            self.url,
            self.payload,
            format="multipart",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(Incident.objects.count(), 0)


    def test_my_statuses_requires_authentication(self):
        url = reverse("incident-my-statuses")

        response = self.client.get(url)

        self.assertIn(response.status_code, (401, 403))

    def test_my_statuses_owner_isolation_and_review(self):
        incident = Incident.objects.create(
            trekking=self.trekking,
            incident_type=IncidentType.choices[0][0],
            description="Incidente para consultar estado.",
            registered_at=timezone.now(),
        )

        follow_up = IncidentFollowUp.objects.create(
            incident=incident,
            status=IncidentReviewStatus.REVIEWING,
            notes="Observación interna de prueba.",
        )

        url = reverse("incident-my-statuses")

        self.client.force_authenticate(user=self.owner)
        response = self.client.get(url)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["data"]), 1)

        item = response.data["data"][0]

        self.assertEqual(item["id"], incident.pk)
        self.assertEqual(
            item["status"],
            IncidentReviewStatus.REVIEWING,
        )
        self.assertNotIn("notes", item)

        follow_up.status = IncidentReviewStatus.RESOLVED
        follow_up.save()

        response = self.client.get(url)

        self.assertEqual(
            response.data["data"][0]["status"],
            IncidentReviewStatus.RESOLVED,
        )

        self.client.force_authenticate(user=self.other_user)
        response = self.client.get(url)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["data"], [])
