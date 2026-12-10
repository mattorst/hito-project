
"""Crea el circuito académico INACAP a partir del GeoJSON de la demostración."""

from datetime import time, timedelta
from decimal import Decimal
from getpass import getpass

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.parks.models import Park, Trail, Checkpoint


# Geometría del sendero.
# GeoJSON utiliza el orden [longitud, latitud].
ROUTE = {
    "type": "LineString",
    "coordinates": [
        [-71.622660, -35.436718],
        [-71.623223, -35.437733],
        [-71.624490, -35.437351],
        [-71.624157, -35.436641],
    ],
}


# Checkpoints del circuito académico.
# Orden: nombre, tipo, latitud, longitud.
POINTS = [
    ("Inicio INACAP", "ENTRY", "-35.436718", "-71.622660"),
    ("Checkpoint 1", "NORMAL", "-35.437709", "-71.623240"),
    ("Checkpoint 2", "NORMAL", "-35.437332", "-71.624493"),
    ("Destino INACAP", "VIEWPOINT", "-35.436614", "-71.624187"),
]


class Command(BaseCommand):
    help = (
        "Crea el circuito académico INACAP "
        "y tres cuentas de prueba sin privilegios."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--altitude",
            type=int,
            default=0,
        )

    @transaction.atomic
    def handle(self, *args, **opts):

        if opts["altitude"] < 0:
            raise CommandError("Altitud inválida.")

        # Crear parque demostrativo.
        park, _ = Park.objects.get_or_create(
            name="INACAP Talca - DEMO Hito",
            defaults={
                "description": (
                    "Demostración académica. No es un parque real "
                    "ni un servicio de rescate."
                ),
                "region": "Maule",
                "latitude": Decimal(POINTS[0][2]),
                "longitude": Decimal(POINTS[0][3]),
                "default_return_time": time(23, 59),
                "is_active": True,
            },
        )

        # Configuración del sendero.
        defaults = {
            "description": (
                "Circuito académico de ida y regreso. "
                "Escaneo desde la sala para fines de demostración. "
                "SOS y reportes exclusivamente de prueba."
            ),
            "difficulty": "EASY",
            "status": "OPEN",
            "estimated_duration": timedelta(minutes=15),
            "distance_km": Decimal("0.69"),
            "max_altitude": opts["altitude"],
            "route_geojson": ROUTE,
            "is_active": True,
        }

        # Crear o recuperar el sendero.
        trail, created = Trail.objects.get_or_create(
            park=park,
            name="Circuito académico - DEMO",
            defaults=defaults,
        )

        # Identificadores QR oficiales de la demostración.
        ids = [
            f"HITO-INACAP-DEMO-{n:02d}"
            for n in range(1, 5)
        ]

        existing = list(
            trail.checkpoints.order_by("sequence")
        )

        # Comprobar si el circuito ya está actualizado.
        same = (
            trail.route_geojson == ROUTE
            and len(existing) == 4
            and all(
                cp.sequence == n
                and cp.qr_identifier == ids[n - 1]
                and cp.name == p[0]
                and cp.checkpoint_type == p[1]
                and cp.latitude == Decimal(p[2])
                and cp.longitude == Decimal(p[3])
                for n, (cp, p) in enumerate(
                    zip(existing, POINTS), 1
                )
            )
        )

        if not same:

            # Proteger el historial de trekkings existentes.
            if trail.trekkings.exists():
                raise CommandError(
                    "El circuito ya tiene trekkings registrados. "
                    "No se modificará su historial."
                )

            # Evitar modificar checkpoints ajenos.
            if any(
                cp.qr_identifier not in ids
                for cp in existing
            ):
                raise CommandError(
                    "Hay checkpoints ajenos al circuito DEMO. "
                    "No se modificarán."
                )

            # Evitar conflictos de identificadores QR.
            if Checkpoint.objects.filter(
                qr_identifier__in=ids
            ).exclude(trail=trail).exists():
                raise CommandError(
                    "Un QR DEMO pertenece a otro sendero."
                )

            trail.checkpoints.all().delete()

            # Actualizar información y geometría del sendero.
            for key, value in defaults.items():
                setattr(trail, key, value)

            trail.save()

            # Actualizar ubicación del parque.
            park.latitude = Decimal(POINTS[0][2])
            park.longitude = Decimal(POINTS[0][3])

            park.save(
                update_fields=[
                    "latitude",
                    "longitude",
                    "updated_at",
                ]
            )

            # Crear los cuatro checkpoints.
            for n, (name, kind, lat, lon) in enumerate(
                POINTS, 1
            ):
                Checkpoint.objects.create(
                    trail=trail,
                    sequence=n,
                    name=name,
                    checkpoint_type=kind,
                    qr_identifier=ids[n - 1],
                    latitude=Decimal(lat),
                    longitude=Decimal(lon),
                    radius_meters=50,
                    is_active=True,
                )

        # Crear las cuentas de demostración.
        User = get_user_model()

        for n in range(1, 4):

            username = f"profesor{n}"
            email = f"{username}@example.invalid"

            user = User.objects.filter(
                username=username
            ).first()

            if user:

                if (
                    user.is_staff
                    or user.is_superuser
                    or user.email.lower() != email
                ):
                    raise CommandError(
                        f"Cuenta existente incompatible: {username}"
                    )

                self.stdout.write(
                    f"{username}: ya existe; contraseña sin cambios."
                )

                continue

            if User.objects.filter(
                email__iexact=email
            ).exists():
                raise CommandError(
                    f"Correo de prueba ocupado: {email}"
                )

            password = getpass(
                f"Contraseña de prueba para {username}: "
            )

            if len(password) < 8:
                raise CommandError(
                    "La contraseña debe tener al menos 8 caracteres."
                )

            User.objects.create_user(
                username=username,
                email=email,
                password=password,
                is_staff=False,
                is_superuser=False,
            )

            self.stdout.write(f"{username}: creado.")

        self.stdout.write(
            self.style.SUCCESS(
                f"Circuito DEMO: parque {park.pk}, "
                f"sendero {trail.pk}; 4 QR."
            )
        )
