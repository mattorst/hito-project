from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from .serializers import RegisterSerializer, PrivacyAcceptanceSerializer
from .privacy import PRIVACY_POLICY_VERSION
from django.utils import timezone
from django.contrib.auth import get_user_model


class RegisterView(generics.CreateAPIView):
    """Registro público de excursionistas."""

    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "registration"

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        return Response(
            {
                "message": "Cuenta creada correctamente.",
                "user": {
                    "id": user.id,
                    "username": user.username,
                    "email": user.email,
                },
            },
            status=status.HTTP_201_CREATED,
        )


class CurrentUserProfileView(generics.GenericAPIView):
    """Devuelve exclusivamente los datos del usuario autenticado."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, *args, **kwargs):
        user = request.user
        return Response({
            "id": user.id,
            "username": user.username,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "email": user.email,
        })


class PrivacyAcceptanceView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = PrivacyAcceptanceSerializer

    def get(self, request, *args, **kwargs):
        user = request.user
        return Response({
            "current_version": PRIVACY_POLICY_VERSION,
            "accepted_version": user.privacy_policy_version,
            "accepted_at": user.privacy_accepted_at,
        })

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        # Una aceptación repetida no cambia la fecha original.
        User = get_user_model()
        from django.db import transaction
        with transaction.atomic():
            user = User.objects.select_for_update().get(pk=request.user.pk)
            if user.privacy_policy_version != PRIVACY_POLICY_VERSION or user.privacy_accepted_at is None:
                user.privacy_policy_version = PRIVACY_POLICY_VERSION
                user.privacy_accepted_at = timezone.now()
                user.save(update_fields=["privacy_policy_version", "privacy_accepted_at"])
        return Response({
            "current_version": PRIVACY_POLICY_VERSION,
            "accepted_version": user.privacy_policy_version,
            "accepted_at": user.privacy_accepted_at,
        })
