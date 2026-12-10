from datetime import timedelta, time
from decimal import Decimal
from django.contrib.auth import get_user_model
from django.test import TestCase, Client
from django.urls import reverse
from django.utils import timezone
from apps.incidents.models import Incident, IncidentType, IncidentFollowUp, IncidentReviewStatus
from apps.parks.models import Park, Trail
from apps.rescues.models import Rescue, RescueStatus
from apps.trekkings.models import Trekking, TrekkingStatus
from .models import NotificationRead


class NotificationTests(TestCase):
    def setUp(self):
        User = get_user_model()
        self.ranger = User.objects.create_user(username='notify_ranger', is_staff=True)
        self.other = User.objects.create_user(username='notify_other', is_staff=True)
        self.hiker = User.objects.create_user(username='notify_hiker')
        park = Park.objects.create(name='Parque prueba', description='Prueba', region='Maule', latitude=Decimal('-35.44'), longitude=Decimal('-71.63'), default_return_time=time(18))
        trail = Trail.objects.create(park=park, name='Sendero prueba', distance_km=5, estimated_duration=timedelta(hours=3), max_altitude=1200)
        now = timezone.now()
        trekking = Trekking.objects.create(user=self.hiker, trail=trail, status=TrekkingStatus.IN_PROGRESS, started_at=now-timedelta(hours=1), estimated_return_time=now+timedelta(hours=2))
        self.incident = Incident.objects.create(trekking=trekking, incident_type=IncidentType.OTHER, description='Prueba', registered_at=now-timedelta(days=1))
        self.sos = Rescue.objects.create(trekking=trekking, status=RescueStatus.ACTIVE, started_at=now)
        self.feed = reverse('dashboard:notification_feed')
        self.mark = reverse('dashboard:notification_read', args=['sos', self.sos.pk])

    def test_requires_staff(self):
        self.assertEqual(self.client.get(self.feed).status_code, 302)
        self.client.force_login(self.hiker)
        self.assertEqual(self.client.get(self.feed).status_code, 403)
        self.assertEqual(self.client.post(self.mark).status_code, 403)

    def test_feed_prioritizes_sos_and_reports_receipt_time(self):
        self.client.force_login(self.ranger)
        response = self.client.get(self.feed)
        self.assertEqual(response.status_code, 200)
        self.assertIn('no-store', response['Cache-Control'])
        data = response.json()
        self.assertEqual(data['unread'], 2)
        self.assertEqual(data['items'][0]['kind'], 'sos')
        self.assertEqual(data['items'][1]['received'], self.incident.created_at.isoformat())

    def test_read_is_idempotent_and_per_user(self):
        self.client.force_login(self.ranger)
        self.assertEqual(self.client.post(self.mark).status_code, 200)
        self.assertEqual(self.client.post(self.mark).status_code, 200)
        self.assertEqual(NotificationRead.objects.count(), 1)
        self.assertEqual(self.client.get(self.feed).json()['unread'], 1)
        self.sos.refresh_from_db()
        self.assertEqual(self.sos.status, RescueStatus.ACTIVE)
        self.client.force_login(self.other)
        self.assertEqual(self.client.get(self.feed).json()['unread'], 2)

    def test_write_requires_post_and_csrf(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.ranger)
        self.assertEqual(client.get(self.mark).status_code, 405)
        self.assertEqual(client.post(self.mark).status_code, 403)

    def test_missing_event_is_not_marked(self):
        self.client.force_login(self.ranger)
        url = reverse('dashboard:notification_read', args=['incident', 999999])
        self.assertEqual(self.client.post(url).status_code, 404)
        self.assertEqual(NotificationRead.objects.count(), 0)

    def test_closed_events_leave_active_feed(self):
        self.client.force_login(self.ranger)
        self.sos.status = RescueStatus.COMPLETED
        self.sos.finished_at = timezone.now()
        self.sos.closed_reason = 'Atendido'
        self.sos.save()
        IncidentFollowUp.objects.update_or_create(incident=self.incident, defaults={'status': IncidentReviewStatus.RESOLVED})
        data = self.client.get(self.feed).json()
        self.assertEqual(data['unread'], 0)
        self.assertEqual(data['items'], [])
