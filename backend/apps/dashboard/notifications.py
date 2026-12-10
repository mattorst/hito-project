from django.db.models import Exists, OuterRef, Q
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.urls import reverse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET, require_POST

from apps.incidents.models import Incident, IncidentReviewStatus
from apps.rescues.models import Rescue, RescueStatus
from .models import NotificationRead
from .views import staff_required


SOURCES = {'incident': Incident, 'sos': Rescue}


@staff_required
@never_cache
@require_GET
def notification_feed(request):
    items = []
    unread_count = 0
    for kind, model in SOURCES.items():
        receipts = NotificationRead.objects.filter(user=request.user, kind=kind, event_id=OuterRef('pk'))
        qs = model.objects.select_related('trekking__user', 'trekking__trail').annotate(is_read=Exists(receipts))
        if kind == "sos":
            qs = qs.filter(status=RescueStatus.ACTIVE)
        else:
            qs = qs.filter(Q(follow_up__isnull=True) | Q(follow_up__status__in=[IncidentReviewStatus.PENDING, IncidentReviewStatus.REVIEWING]))
        unread_count += qs.filter(is_read=False).count()
        # Active events remain visible even after being read.
        for event in qs.order_by('is_read', '-created_at', '-pk')[:40]:
            sos = kind == 'sos'
            items.append({
                'id': event.pk, 'kind': kind, 'read': event.is_read,
                'active': True,
                'title': 'Solicitud SOS' if sos else event.get_incident_type_display(),
                'person': event.trekking.user.username,
                'trail': event.trekking.trail.name,
                'received': event.created_at.isoformat(),
                'url': reverse('dashboard:rescue_detail' if sos else 'dashboard:incident_detail', args=[event.pk]),
            })
    items.sort(key=lambda x: (not x['read'], x['kind'] == 'sos', x['received']), reverse=True)
    return JsonResponse({'items': items, 'unread': unread_count})


@staff_required
@never_cache
@require_POST
def notification_read(request, kind, pk):
    model = SOURCES.get(kind)
    if model is None:
        return JsonResponse({'error': 'Tipo inválido'}, status=400)
    get_object_or_404(model, pk=pk)
    NotificationRead.objects.get_or_create(user=request.user, kind=kind, event_id=pk)
    return JsonResponse({'ok': True})
