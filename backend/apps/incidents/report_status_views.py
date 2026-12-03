
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.incidents.models import Incident
from apps.incidents.models_followup import IncidentReviewStatus
from apps.shared.responses import success_response


class MyIncidentStatusesAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        incidents = (
            Incident.objects
            .filter(trekking__user=request.user)
            .select_related("follow_up")
            .prefetch_related("public_messages")
            .order_by("-registered_at", "-id")
        )

        data = []

        for incident in incidents:
            follow_up = getattr(
                incident,
                "follow_up",
                None,
            )

            # =====================================
            # MENSAJES PARA EL EXCURSIONISTA
            # =====================================
            # Solo se exponen los mensajes públicos.
            # Las observaciones internas del
            # guardaparque no se incluyen en la API.

            public_messages = [
                {
                    "id": item.id,
                    "message": item.message,
                    "created_at": item.created_at.isoformat(),
                }
                for item in sorted(
                    incident.public_messages.all(),
                    key=lambda item: (
                        item.created_at,
                        item.id,
                    ),
                )
            ]

            data.append({
                "id": incident.pk,
                "local_id": (
                    str(incident.local_id)
                    if incident.local_id else None
                ),
                "trekking_id": incident.trekking_id,
                "incident_type": incident.incident_type,
                "registered_at": (
                    incident.registered_at.isoformat()
                ),
                "status": (
                    follow_up.status
                    if follow_up
                    else IncidentReviewStatus.PENDING
                ),
                "updated_at": (
                    follow_up.updated_at.isoformat()
                    if follow_up
                    else None
                ),
                "public_messages": public_messages,
            })

        return success_response(
            data=data,
            message=(
                "Estados de incidentes obtenidos correctamente."
            ),
        )
