
import { getDatabase } from "@/features/trekking/storage/database";
import { getCachedTrails } from "@/features/parks/storage/catalogStorage";

export interface ShareCoordinate {
  latitude: number;
  longitude: number;
  breakBefore: boolean;
}

export interface TrekkingShareData {
  trailName: string;
  distanceKm: number | null;
  paceSecondsPerKm: number | null;
  maxAltitudeMeters: number | null;
  durationSeconds: number;
  coordinates: ShareCoordinate[];
}

interface GpsRow {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  altitude: number | null;
  recorded_at: string;
}

interface LocalTrekkingRow {
  trail_id: number;
  status: string;
}

const MAX_ACCURACY_METERS = 45;
const MIN_MOVEMENT_METERS = 4;
const MAX_WALKING_SPEED_MPS = 5.5;
const DISTANCE_TOLERANCE_METERS = 10;
const MAX_CONTINUOUS_GAP_SECONDS = 90;

function distanceMeters(a: GpsRow, b: GpsRow): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;

  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(dLon / 2) ** 2;

  return (
    6371000 *
    2 *
    Math.atan2(
      Math.sqrt(x),
      Math.sqrt(Math.max(0, 1 - x)),
    )
  );
}

function validGpsPoint(point: GpsRow): boolean {
  return (
    Number.isFinite(point.latitude) &&
    point.latitude >= -90 &&
    point.latitude <= 90 &&
    Number.isFinite(point.longitude) &&
    point.longitude >= -180 &&
    point.longitude <= 180 &&
    (
      point.accuracy === null ||
      (
        Number.isFinite(point.accuracy) &&
        point.accuracy >= 0 &&
        point.accuracy <= MAX_ACCURACY_METERS
      )
    ) &&
    Number.isFinite(Date.parse(point.recorded_at))
  );
}

function calculateTrack(points: GpsRow[]): {
  coordinates: ShareCoordinate[];
  distanceKm: number | null;
  maxAltitudeMeters: number | null;
} {
  const coordinates: ShareCoordinate[] = [];

  let previous: GpsRow | null = null;
  let totalMeters = 0;
  let acceptedSegments = 0;
  let maxAltitudeMeters: number | null = null;

  const acceptAltitude = (p: GpsRow) => {
    if (
      p.altitude !== null &&
      Number.isFinite(p.altitude) &&
      p.altitude >= -500 &&
      p.altitude <= 9000
    ) {
      maxAltitudeMeters =
        maxAltitudeMeters === null
          ? p.altitude
          : Math.max(maxAltitudeMeters, p.altitude);
    }
  };

  for (const point of points) {
    if (!validGpsPoint(point)) {
      continue;
    }

    if (!previous) {
      coordinates.push({
        latitude: point.latitude,
        longitude: point.longitude,
        breakBefore: true,
      });

      previous = point;
      acceptAltitude(point);
      continue;
    }

    const elapsed =
      (
        Date.parse(point.recorded_at) -
        Date.parse(previous.recorded_at)
      ) / 1000;

    if (elapsed <= 0) {
      continue;
    }

    const meters = distanceMeters(previous, point);

    if (elapsed > MAX_CONTINUOUS_GAP_SECONDS) {
      coordinates.push({
        latitude: point.latitude,
        longitude: point.longitude,
        breakBefore: true,
      });

      previous = point;
      acceptAltitude(point);
      continue;
    }

    if (meters < MIN_MOVEMENT_METERS) {
      continue;
    }

    if (
      meters >
      MAX_WALKING_SPEED_MPS * elapsed +
        DISTANCE_TOLERANCE_METERS
    ) {
      continue;
    }

    coordinates.push({
      latitude: point.latitude,
      longitude: point.longitude,
      breakBefore: false,
    });

    totalMeters += meters;
    acceptedSegments += 1;
    previous = point;

    acceptAltitude(point);
  }

  return {
    coordinates,
    distanceKm:
      acceptedSegments > 0
        ? totalMeters / 1000
        : null,
    maxAltitudeMeters,
  };
}

export async function getTrekkingShareData(args: {
  localId?: string;
  ownerUserId?: string;
  trailId: number;
  startedAt: string;
  finishedAt: string;
}): Promise<TrekkingShareData> {
  const durationSeconds = Math.max(
    0,
    Math.round(
      (
        Date.parse(args.finishedAt) -
        Date.parse(args.startedAt)
      ) / 1000,
    ),
  );

  let trailName = "Sendero";

  try {
    const trails = await getCachedTrails();

    const trail = trails.find(
      (item) => item.id === args.trailId,
    );

    if (trail?.name?.trim()) {
      trailName = trail.name.trim();
    }
  } catch (error) {
    console.warn(
      "[Hito Compartir] Nombre del sendero no disponible:",
      error,
    );
  }

  const fallback: TrekkingShareData = {
    trailName,
    distanceKm: null,
    paceSecondsPerKm: null,
    maxAltitudeMeters: null,
    durationSeconds,
    coordinates: [],
  };

  // La ruta local solo se consulta con identidad verificada.
  if (
    !args.localId ||
    !args.ownerUserId ||
    !/^[1-9]\d*$/.test(args.ownerUserId)
  ) {
    return fallback;
  }

  const db = await getDatabase();

  const local =
    await db.getFirstAsync<LocalTrekkingRow>(
      `
        SELECT trail_id, status
        FROM local_trekkings
        WHERE local_id = ?
          AND owner_user_id = ?
        LIMIT 1;
      `,
      [args.localId, args.ownerUserId],
    );

  if (
    !local ||
    local.status !== "COMPLETED" ||
    local.trail_id !== args.trailId
  ) {
    return fallback;
  }

  const rows = await db.getAllAsync<GpsRow>(
    `
      SELECT
        latitude,
        longitude,
        accuracy,
        altitude,
        recorded_at
      FROM tracking_points
      WHERE trekking_local_id = ?
        AND recorded_at >= ?
        AND recorded_at <= ?
      ORDER BY recorded_at ASC, id ASC;
    `,
    [
      args.localId,
      args.startedAt,
      args.finishedAt,
    ],
  );

  const track = calculateTrack(rows);

  const paceSecondsPerKm =
    track.distanceKm &&
    track.distanceKm > 0.01
      ? durationSeconds / track.distanceKm
      : null;

  return {
    ...fallback,
    ...track,
    paceSecondsPerKm,
  };
}
