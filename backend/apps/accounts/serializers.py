
from django.contrib.auth import get_user_model, password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from django.utils import timezone
from .privacy import PRIVACY_POLICY_VERSION


User = get_user_model()


class PrivacyAcceptanceSerializer(serializers.Serializer):
    privacy_accepted = serializers.BooleanField(required=True)
    privacy_policy_version = serializers.CharField(max_length=32)

    def validate_privacy_accepted(self, value):
        if value is not True:
            raise serializers.ValidationError("Debes confirmar que has leído la política de privacidad.")
        return value

    def validate_privacy_policy_version(self, value):
        if value != PRIVACY_POLICY_VERSION:
            raise serializers.ValidationError("La política de privacidad ha cambiado. Actualiza Hito.")
        return value


class RegisterSerializer(serializers.ModelSerializer):
    privacy_accepted = serializers.BooleanField(write_only=True, required=True)
    privacy_policy_version = serializers.CharField(write_only=True, max_length=32)
    email = serializers.EmailField(required=True)
    password = serializers.CharField(
        write_only=True,
        required=True,
        trim_whitespace=False,
    )
    password_confirm = serializers.CharField(
        write_only=True,
        required=True,
        trim_whitespace=False,
    )

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "password",
            "password_confirm",
            "privacy_accepted",
            "privacy_policy_version",
        )
        read_only_fields = ("id",)

    def validate_email(self, value):
        email = value.strip().lower()

        if User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError(
                "Ya existe una cuenta con este correo electrónico."
            )

        return email

    def validate(self, attrs):
        acceptance = PrivacyAcceptanceSerializer(data={
            "privacy_accepted": attrs.get("privacy_accepted"),
            "privacy_policy_version": attrs.get("privacy_policy_version"),
        })
        acceptance.is_valid(raise_exception=True)
        password = attrs.get("password")
        password_confirm = attrs.get("password_confirm")

        if password != password_confirm:
            raise serializers.ValidationError({
                "password_confirm": "Las contraseñas no coinciden."
            })

        user = User(
            username=attrs.get("username"),
            email=attrs.get("email"),
        )

        try:
            password_validation.validate_password(password, user=user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({
                "password": list(exc.messages)
            })

        return attrs

    def create(self, validated_data):
        validated_data.pop("password_confirm")

        return User.objects.create_user(
            username=validated_data["username"],
            email=validated_data["email"],
            password=validated_data["password"],
            privacy_policy_version=PRIVACY_POLICY_VERSION,
            privacy_accepted_at=timezone.now(),
            is_staff=False,
            is_superuser=False,
        )
