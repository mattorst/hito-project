
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from apps.rescues.models import Rescue
from apps.shared.responses import success_response


class MyRescueStatusesAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        rescues = (
            Rescue.objects
            .filter(trekking__user=request.user)
            .prefetch_related("public_messages")
            .order_by("-started_at", "-id")
        )

        data = []

        for rescue in rescues:

            # =====================================
            # MENSAJES PARA EL EXCURSIONISTA
            # =====================================
            # Solo se incluyen mensajes públicos.
            # No se exponen las observaciones
            # internas ni los motivos de cierre.

            public_messages = [
                {
                    "id": item.id,
                    "message": item.message,
                    "created_at": item.created_at.isoformat(),
                }
                for item in sorted(
                    rescue.public_messages.all(),
                    key=lambda item: (
                        item.created_at,
                        item.id,
                    ),
                )
            ]

            # =====================================
            # ESTADO DEL RESCATE
            # =====================================

            data.append({
                "id": rescue.pk,
                "local_id": (
                    str(rescue.local_id)
                    if rescue.local_id
                    else None
                ),
                "trekking_id": rescue.trekking_id,
                "status": rescue.status,
                "started_at": rescue.started_at.isoformat(),
                "finished_at": (
                    rescue.finished_at.isoformat()
                    if rescue.finished_at
                    else None
                ),
                "public_messages": public_messages,
            })

        return success_response(
            data=data,
            message="Estados de rescates obtenidos correctamente.",
        )
