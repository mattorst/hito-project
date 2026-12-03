
from django.contrib import messages
from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.shortcuts import (
    get_object_or_404,
    redirect,
    render,
)
from django.utils import timezone

from apps.rescues.models import (
    Rescue,
    RescueStatus,
)

from apps.rescues.models_audit import (
    RescueAuditAction,
    RescueAuditLog,
    RescuePublicMessage,
)

from .communication_forms import PublicMessageForm

from .rescue_forms import (
    RescueCloseForm,
    RescueNotesForm,
)

from .views import staff_required


@staff_required
def rescue_detail(request, pk):
    """
    Detalle y gestión de una solicitud SOS.

    Operaciones:
    - Consultar la solicitud
    - Guardar observaciones internas
    - Completar o cancelar el rescate
    - Enviar mensajes al excursionista
    - Consultar historial de auditoría
    - Consultar historial de mensajes públicos

    No modifica el estado del trekking.

    Los mensajes al excursionista se almacenan
    independientemente de las observaciones internas.
    """

    rescue = get_object_or_404(
        Rescue.objects.select_related(
            "trekking",
            "trekking__user",
            "trekking__trail",
            "trekking__trail__park",
        ),
        pk=pk,
    )

    notes_form = RescueNotesForm(
        initial={
            "notes": rescue.notes,
        }
    )

    close_form = RescueCloseForm()

    # =====================================
    # GESTIÓN DE SOLICITUD SOS
    # =====================================

    if request.method == "POST":

        # =====================================
        # VALIDACIÓN DE PERMISOS
        # =====================================
        # Solo personal con autorización para
        # modificar solicitudes de rescate.
        # Los superusuarios conservan el acceso.

        if not request.user.has_perm(
            "rescues.change_rescue"
        ):
            raise PermissionDenied(
                "No tiene permiso para modificar "
                "solicitudes de rescate."
            )

        action = request.POST.get("action")

        if action not in (
            "save_notes",
            "close_rescue",
            "send_public_message",
        ):
            messages.error(
                request,
                "La acción solicitada no es válida.",
            )

            return redirect(
                "dashboard:rescue_detail",
                pk=pk,
            )

        # =====================================
        # MENSAJE PÚBLICO AL EXCURSIONISTA
        # =====================================
        # Independiente de las observaciones,
        # auditoría y cierre de la solicitud SOS.
        #
        # Se permite registrar mensajes aunque
        # el rescate ya esté cerrado.
        #
        # No implica que el excursionista ya
        # haya recibido el mensaje: la app
        # debe sincronizar con Django.

        if action == "send_public_message":

            public_form = PublicMessageForm(
                request.POST
            )

            if public_form.is_valid():

                RescuePublicMessage.objects.create(
                    rescue=rescue,
                    message=(
                        public_form.cleaned_data["message"]
                    ),
                    author=request.user,
                    author_username=(
                        request.user.get_username()
                    ),
                )

                messages.success(
                    request,
                    "Mensaje registrado para el "
                    "excursionista. Estará disponible "
                    "cuando su aplicación sincronice.",
                )

            else:
                messages.error(
                    request,
                    "No se pudo registrar el mensaje. "
                    "Debe contener entre 5 y "
                    "1000 caracteres.",
                )

            return redirect(
                "dashboard:rescue_detail",
                pk=pk,
            )

        # =====================================
        # GUARDAR OBSERVACIONES
        # =====================================

        if action == "save_notes":

            notes_form = RescueNotesForm(
                request.POST
            )

            if notes_form.is_valid():

                with transaction.atomic():

                    locked = get_object_or_404(
                        Rescue.objects.select_for_update(),
                        pk=pk,
                    )

                    if locked.status != RescueStatus.ACTIVE:

                        messages.error(
                            request,
                            "El rescate ya está cerrado. "
                            "No puede modificarse.",
                        )

                    else:

                        previous_notes = locked.notes or ""

                        new_notes = (
                            notes_form.cleaned_data["notes"]
                        )

                        if previous_notes == new_notes:

                            messages.info(
                                request,
                                "No se detectaron cambios "
                                "en las observaciones.",
                            )

                        else:

                            previous_status = locked.status

                            locked.notes = new_notes

                            locked.save(
                                update_fields=["notes"]
                            )

                            RescueAuditLog.objects.create(
                                rescue=locked,
                                actor=request.user,
                                actor_username=(
                                    request.user.get_username()
                                ),
                                action=(
                                    RescueAuditAction.NOTES_UPDATED
                                ),
                                previous_status=previous_status,
                                new_status=locked.status,
                                previous_notes=previous_notes,
                                new_notes=new_notes,
                            )

                            messages.success(
                                request,
                                "Observaciones guardadas "
                                "y acción registrada "
                                "en la auditoría.",
                            )

                return redirect(
                    "dashboard:rescue_detail",
                    pk=pk,
                )

        # =====================================
        # CERRAR SOLICITUD DE RESCATE
        # =====================================

        elif action == "close_rescue":

            close_form = RescueCloseForm(
                request.POST
            )

            if close_form.is_valid():

                with transaction.atomic():

                    locked = get_object_or_404(
                        Rescue.objects.select_for_update(),
                        pk=pk,
                    )

                    if locked.status != RescueStatus.ACTIVE:

                        messages.error(
                            request,
                            "La solicitud ya fue cerrada. "
                            "No se realizaron cambios.",
                        )

                    else:

                        previous_status = locked.status

                        new_status = (
                            close_form.cleaned_data["status"]
                        )

                        reason = (
                            close_form.cleaned_data[
                                "closed_reason"
                            ]
                        )

                        locked.status = new_status
                        locked.closed_reason = reason
                        locked.finished_at = timezone.now()

                        # Ejecuta validaciones del modelo.
                        locked.save(
                            update_fields=[
                                "status",
                                "closed_reason",
                                "finished_at",
                            ]
                        )

                        if new_status == RescueStatus.COMPLETED:

                            audit_action = (
                                RescueAuditAction.COMPLETED
                            )

                        else:

                            audit_action = (
                                RescueAuditAction.CANCELLED
                            )

                        RescueAuditLog.objects.create(
                            rescue=locked,
                            actor=request.user,
                            actor_username=(
                                request.user.get_username()
                            ),
                            action=audit_action,
                            previous_status=previous_status,
                            new_status=new_status,
                            previous_notes=locked.notes or "",
                            new_notes=locked.notes or "",
                            closed_reason=reason,
                        )

                        messages.success(
                            request,
                            "La solicitud fue cerrada "
                            "y la operación quedó "
                            "registrada en la auditoría.",
                        )

                return redirect(
                    "dashboard:rescue_detail",
                    pk=pk,
                )

    # =====================================
    # POSICIÓN REGISTRADA DEL SOS
    # =====================================

    rescue_position = None

    if (
        rescue.latitude is not None
        and rescue.longitude is not None
    ):

        rescue_position = {
            "lat": float(rescue.latitude),
            "lng": float(rescue.longitude),
            "started_at": timezone.localtime(
                rescue.started_at
            ).strftime("%d/%m/%Y %H:%M:%S"),
            "active": (
                rescue.status == RescueStatus.ACTIVE
            ),
        }

    # =====================================
    # HISTORIAL DE AUDITORÍA INTERNA
    # =====================================

    audit_logs = (
        RescueAuditLog.objects.filter(
            rescue=rescue
        )
        .select_related("actor")
        .order_by("-created_at", "-id")
    )

    # =====================================
    # HISTORIAL DE MENSAJES PÚBLICOS
    # =====================================
    # Los mensajes destinados al excursionista
    # no contienen automáticamente las notas
    # ni los motivos de cierre del rescate.

    public_messages = (
        RescuePublicMessage.objects.filter(
            rescue_id=pk
        )
        .order_by("-created_at", "-id")
    )

    # =====================================
    # CONTEXTO DE LA PLANTILLA
    # =====================================

    context = {
        "rescue": rescue,
        "notes_form": notes_form,
        "close_form": close_form,
        "rescue_position": rescue_position,
        "is_active": (
            rescue.status == RescueStatus.ACTIVE
        ),
        "audit_logs": audit_logs,
        "public_messages": public_messages,
    }

    return render(
        request,
        "dashboard/rescue_detail.html",
        context,
    )
