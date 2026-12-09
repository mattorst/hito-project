import hashlib

from django.contrib.auth.models import Permission
from django.db import IntegrityError, transaction
from django.shortcuts import redirect, render
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_http_methods

from apps.accounts.models import RangerInvitation
from .forms import RangerRegistrationForm


@never_cache
@csrf_protect
@require_http_methods(["GET", "POST"])
def register_ranger(request):
    form = RangerRegistrationForm(request.POST if request.method == "POST" else None)
    if request.method == "POST" and form.is_valid():
        digest = hashlib.sha256(form.cleaned_data["invitation"].encode()).hexdigest()
        now = timezone.now()
        try:
            with transaction.atomic():
                claimed = RangerInvitation.objects.filter(
                    token_digest=digest, email__iexact=form.cleaned_data["email"],
                    expires_at__gt=now, used_at__isnull=True,
                ).update(used_at=now)
                if claimed != 1:
                    form.add_error("invitation", "Invitación inválida, vencida o utilizada.")
                else:
                    user = form.save(commit=False)
                    user.email = form.cleaned_data["email"]
                    user.is_staff = True
                    user.is_superuser = False
                    user.is_active = True
                    user.save()
                    incident = Permission.objects.get(content_type__app_label="incidents", codename="change_incidentfollowup")
                    rescue = Permission.objects.get(content_type__app_label="rescues", codename="change_rescue")
                    user.user_permissions.add(incident, rescue)
                    return redirect("dashboard:login")
        except IntegrityError:
            form.add_error(None, "No se pudo crear la cuenta. Revisa los datos e inténtalo nuevamente.")
    return render(request, "dashboard/login.html", {"form": form, "ranger_registration": True})
