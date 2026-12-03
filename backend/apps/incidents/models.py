
import uuid

from django.core.exceptions import ValidationError
from django.db import models

from apps.trekkings.models import Trekking

from .models_followup import (
    IncidentFollowUp,
    IncidentReviewStatus,
    IncidentAuditLog,
    IncidentPublicMessage,
)


class IncidentType(models.TextChoices):
    PERSON_INJURED = "PERSON_INJURED", "Persona lesionada"
    DANGEROUS_ANIMAL = "DANGEROUS_ANIMAL", "Animal peligroso"
    LANDSLIDE = "LANDSLIDE", "Derrumbe"
    FALLEN_TREE = "FALLEN_TREE", "Árbol caído"
    BLOCKED_TRAIL = "BLOCKED_TRAIL", "Sendero bloqueado"
    LOST_PERSON = "LOST_PERSON", "Persona extraviada"
    WEATHER = "WEATHER", "Condiciones climáticas"
    OTHER = "OTHER", "Otro"


class Incident(models.Model):
    """
    Incidente reportado durante un trekking.

    Admite registros online originales y registros
    creados offline en SQLite mediante UUID.

    El UUID no cambia durante los reintentos de
    sincronización.
    """

    local_id = models.UUIDField(
        null=True,
        blank=True,
        unique=True,
        editable=False,
        verbose_name="Identificador local de sincronización",
    )

    trekking = models.ForeignKey(
        Trekking,
        on_delete=models.CASCADE,
        related_name="incidents",
        verbose_name="Trekking",
    )

    incident_type = models.CharField(
        max_length=30,
        choices=IncidentType.choices,
        verbose_name="Tipo de incidente",
    )

    description = models.TextField(
        verbose_name="Descripción",
    )

    latitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        null=True,
        blank=True,
        verbose_name="Latitud",
    )

    longitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        null=True,
        blank=True,
        verbose_name="Longitud",
    )

    registered_at = models.DateTimeField(
        verbose_name="Fecha y hora del registro",
    )

    photo = models.ImageField(
        upload_to="incidents/",
        null=True,
        blank=True,
        verbose_name="Fotografía",
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
        verbose_name="Fecha de creación",
    )

    class Meta:
        verbose_name = "Incidente"
        verbose_name_plural = "Incidentes"
        ordering = ["registered_at"]

    def __str__(self):
        return (
            f"{self.get_incident_type_display()} | "
            f"{self.trekking.user.username} | "
            f"{self.registered_at:%d/%m/%Y %H:%M}"
        )

    def clean(self):
        errors = {}

        if (
            (self.latitude is None)
            != (self.longitude is None)
        ):
            errors["latitude"] = (
                "Las coordenadas deben estar completas "
                "o ambas ausentes."
            )

        if self.latitude is not None:
            if not -90 <= self.latitude <= 90:
                errors["latitude"] = (
                    "La latitud debe estar entre -90 y 90 grados."
                )

        if self.longitude is not None:
            if not -180 <= self.longitude <= 180:
                errors["longitude"] = (
                    "La longitud debe estar entre -180 y 180 grados."
                )

        if not (self.description or "").strip():
            errors["description"] = (
                "La descripción del incidente no puede estar vacía."
            )

        if errors:
            raise ValidationError(errors)

        super().clean()

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)
