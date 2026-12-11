import * as Location from "expo-location";

import type { Checkpoint } from "@/features/parks/types";

import {
  getCachedTrails,
  getCachedParks,
  findCachedCheckpointByQr,
} from "@/features/parks/storage/catalogStorage";

// ---------------------------------------------------------
// CONFIGURACIÓN DE VALIDACIÓN GPS
// ---------------------------------------------------------

// true: habilita la validación de proximidad en senderos reales.
// false: deshabilita la validación de proximidad para pruebas.
// El circuito académico INACAP está exento de la restricción geográfica.
// Validación local únicamente; no sustituye la validación del servidor.

export const ENABLE_QR_PROXIMITY_VALIDATION = true;

export const QR_PROXIMITY_RADIUS_METERS = 50;

const MAX_FIX_AGE_MS = 30_000;
const MAX_ACCURACY_METERS = 25;

const DEMO_CODES = new Set([
  "HITO-INACAP-DEMO-01",
  "HITO-INACAP-DEMO-02",
  "HITO-INACAP-DEMO-03",
  "HITO-INACAP-DEMO-04",
]);

// ---------------------------------------------------------
// VALIDACIÓN DE COORDENADAS
// ---------------------------------------------------------

function coordinate(value: unknown, limit: number): number {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    (typeof value === "string" && !value.trim())
  ) {
    throw new Error("Coordenadas no disponibles.");
  }

  const n = Number(value);

  if (!Number.isFinite(n) || Math.abs(n) > limit) {
    throw new Error("Coordenadas inválidas.");
  }

  return n;
}

// ---------------------------------------------------------
// CÁLCULO DE DISTANCIA — FÓRMULA DE HAVERSINE
// ---------------------------------------------------------

export function distanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const rad = Math.PI / 180;

  const a =
    Math.sin((lat2 - lat1) * rad / 2) ** 2 +
    Math.cos(lat1 * rad) *
      Math.cos(lat2 * rad) *
      Math.sin((lon2 - lon1) * rad / 2) ** 2;

  return (
    2 *
    6371000 *
    Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))))
  );
}

// ---------------------------------------------------------
// EXCEPCIÓN DEL CIRCUITO ACADÉMICO INACAP
// ---------------------------------------------------------

async function isDemoCheckpoint(
  checkpoint: Checkpoint,
): Promise<boolean> {
  if (!DEMO_CODES.has(checkpoint.qr_identifier)) {
    return false;
  }

  const trail = (await getCachedTrails()).find(
    (item) => item.id === checkpoint.trail,
  );

  if (trail?.name !== "Circuito académico - DEMO") {
    return false;
  }

  const park = (await getCachedParks()).find(
    (item) => item.id === trail.park,
  );

  return park?.name === "INACAP Talca - DEMO Hito";
}

// ---------------------------------------------------------
// VALIDACIÓN DE PROXIMIDAD DEL CHECKPOINT
// ---------------------------------------------------------

export async function validateCheckpointProximity(
  checkpoint: Checkpoint,
  trailId: number,
): Promise<void> {
  if (!ENABLE_QR_PROXIMITY_VALIDATION) {
    return;
  }

  // Validar que el checkpoint pertenezca al sendero actual.
  if (checkpoint.trail !== trailId) {
    throw new Error(
      "Este checkpoint no pertenece al sendero actual.",
    );
  }

  // El circuito académico no requiere proximidad geográfica.
  if (await isDemoCheckpoint(checkpoint)) {
    return;
  }

  const lat = coordinate(checkpoint.latitude, 90);
  const lon = coordinate(checkpoint.longitude, 180);

  // Comprobar los permisos de ubicación.

  let permission =
    await Location.getForegroundPermissionsAsync();

  if (!permission.granted) {
    permission =
      await Location.requestForegroundPermissionsAsync();
  }

  if (
    !permission.granted ||
    !(await Location.hasServicesEnabledAsync())
  ) {
    throw new Error(
      "Activa el GPS y concede el permiso de ubicación para escanear.",
    );
  }

  // Limitar la espera a 15 segundos.
  // Una lectura tardía no registra ningún evento.

  let timer: ReturnType<typeof setTimeout> | undefined;
  let fix: Location.LocationObject;

  try {
    fix = await Promise.race([
      Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      }),

      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                "No se obtuvo ubicación a tiempo. Intenta nuevamente.",
              ),
            ),
          15000,
        );
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }

  // Comprobar la antigüedad y precisión de la ubicación GPS.

  const age = Date.now() - fix.timestamp;
  const accuracy = fix.coords.accuracy;

  if (
    !Number.isFinite(age) ||
    age < -5000 ||
    age > MAX_FIX_AGE_MS ||
    accuracy == null ||
    !Number.isFinite(accuracy) ||
    accuracy < 0 ||
    accuracy > MAX_ACCURACY_METERS
  ) {
    throw new Error(
      "La ubicación GPS no es suficientemente reciente o precisa. Intenta nuevamente.",
    );
  }

  // Calcular la distancia entre el usuario y el checkpoint.

  const distance = distanceMeters(
    coordinate(fix.coords.latitude, 90),
    coordinate(fix.coords.longitude, 180),
    lat,
    lon,
  );

  if (distance > QR_PROXIMITY_RADIUS_METERS) {
    throw new Error(
      `Estás a ${Math.round(distance)} m del checkpoint. Acércate a un radio de 50 m.`,
    );
  }
}

// ---------------------------------------------------------
// VALIDACIÓN DE PROXIMIDAD MEDIANTE IDENTIFICADOR QR
// ---------------------------------------------------------

export async function validateQrProximity(
  qr: string,
  trailId: number,
): Promise<void> {
  if (!ENABLE_QR_PROXIMITY_VALIDATION) {
    return;
  }

  const checkpoint = await findCachedCheckpointByQr(qr);

  if (!checkpoint) {
    throw new Error(
      "QR desconocido en el catálogo offline.",
    );
  }

  await validateCheckpointProximity(checkpoint, trailId);
}