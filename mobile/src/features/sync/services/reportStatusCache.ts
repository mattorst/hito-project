
import { getDatabase } from "@/features/trekking/storage/database";

import type {
  RemoteIncidentStatus,
} from "./reportStatusService";

import type {
  RemoteRescueStatus,
} from "./reportStatusService";


// HITO 2 — Caché de estados confirmados por Django.
// No modifica los registros originales ni su sync_status.

let initializationPromise: Promise<void> | null = null;

export async function initializeReportStatusCache(): Promise<void> {
  if (!initializationPromise) {
    initializationPromise = (async () => {
      const db = await getDatabase();

      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS report_status_cache (
          owner_user_id TEXT NOT NULL,
          report_type TEXT NOT NULL
            CHECK (report_type IN ('incident', 'rescue')),
          local_id TEXT NOT NULL,
          server_id INTEGER NOT NULL,
          trekking_server_id INTEGER NOT NULL,
          remote_status TEXT NOT NULL,
          remote_updated_at TEXT,
          fetched_at TEXT NOT NULL,

          PRIMARY KEY (
            owner_user_id,
            report_type,
            local_id
          )
        );

        CREATE INDEX IF NOT EXISTS
          idx_report_status_cache_owner
        ON report_status_cache (
          owner_user_id,
          report_type
        );
      `);
    })().catch((error) => {
      initializationPromise = null;
      throw error;
    });
  }

  await initializationPromise;
}



const INCIDENT_STATUSES = [
  "PENDING",
  "REVIEWING",
  "RESOLVED",
] as const;

interface LocalIncidentMatch {
  local_id: string;
}

export async function cacheMyIncidentStatuses(
  ownerUserId: string,
  incidents: RemoteIncidentStatus[],
): Promise<number> {
  const owner = ownerUserId.trim();

  if (!/^[1-9]\d*$/.test(owner)) {
    throw new Error("Usuario no válido.");
  }

  if (!Array.isArray(incidents)) {
    throw new Error("Respuesta de incidentes inválida.");
  }

  await initializeReportStatusCache();

  const db = await getDatabase();
  let saved = 0;

  await db.withExclusiveTransactionAsync(async (tx) => {
    for (const incident of incidents) {
      if (
        !incident ||
        !incident.local_id ||
        !Number.isSafeInteger(incident.id) ||
        incident.id <= 0 ||
        !Number.isSafeInteger(incident.trekking_id) ||
        incident.trekking_id <= 0 ||
        !INCIDENT_STATUSES.includes(
          incident.status,
        )
      ) {
        continue;
      }

      const local = await tx.getFirstAsync<LocalIncidentMatch>(
        `
        SELECT i.local_id
        FROM local_incidents i
        INNER JOIN local_trekkings t
          ON t.local_id = i.trekking_local_id
        WHERE i.local_id = ?
          AND i.owner_user_id = ?
          AND t.owner_user_id = ?
          AND t.server_id = ?
          AND i.sync_status = 'synced'
        LIMIT 1;
        `,
        [
          incident.local_id,
          owner,
          owner,
          incident.trekking_id,
        ],
      );

      if (!local) {
        continue;
      }

      await tx.runAsync(
        `
        INSERT INTO report_status_cache (
          owner_user_id,
          report_type,
          local_id,
          server_id,
          trekking_server_id,
          remote_status,
          remote_updated_at,
          fetched_at
        )
        VALUES (?, 'incident', ?, ?, ?, ?, ?, ?)
        ON CONFLICT (
          owner_user_id,
          report_type,
          local_id
        )
        DO UPDATE SET
          server_id = excluded.server_id,
          trekking_server_id = excluded.trekking_server_id,
          remote_status = excluded.remote_status,
          remote_updated_at = excluded.remote_updated_at,
          fetched_at = excluded.fetched_at;
        `,
        [
          owner,
          incident.local_id,
          incident.id,
          incident.trekking_id,
          incident.status,
          incident.updated_at,
          new Date().toISOString(),
        ],
      );

      saved += 1;
    }
  });

  return saved;
}




const RESCUE_STATUSES = [
  "ACTIVE",
  "COMPLETED",
  "CANCELLED",
] as const;

interface LocalRescueMatch {
  local_id: string;
  status: string;
}

export async function cacheMyRescueStatuses(
  ownerUserId: string,
  rescues: RemoteRescueStatus[],
): Promise<number> {
  const owner = ownerUserId.trim();

  if (!/^[1-9]\d*$/.test(owner)) {
    throw new Error("Usuario no válido.");
  }

  if (!Array.isArray(rescues)) {
    throw new Error("Respuesta de rescates inválida.");
  }

  await initializeReportStatusCache();

  const db = await getDatabase();
  let saved = 0;

  await db.withExclusiveTransactionAsync(async (tx) => {
    for (const rescue of rescues) {
      if (
        !rescue ||
        typeof rescue.local_id !== "string" ||
        !rescue.local_id.trim() ||
        !Number.isSafeInteger(rescue.id) ||
        rescue.id <= 0 ||
        !Number.isSafeInteger(rescue.trekking_id) ||
        rescue.trekking_id <= 0 ||
        !RESCUE_STATUSES.includes(rescue.status)
      ) {
        continue;
      }

      const local =
        await tx.getFirstAsync<LocalRescueMatch>(
          `
          SELECT r.local_id, r.status
          FROM local_rescues r
          INNER JOIN local_trekkings t
            ON t.local_id = r.trekking_local_id
          WHERE LOWER(r.local_id) = LOWER(?)
            AND r.owner_user_id = ?
            AND t.owner_user_id = ?
            AND t.server_id = ?
            AND r.sync_status = 'synced'
          LIMIT 1;
          `,
          [
            rescue.local_id,
            owner,
            owner,
            rescue.trekking_id,
          ],
        );

      if (!local) {
        continue;
      }

      // Una cancelación local no confirmada nunca
      // debe interpretarse como cancelación remota.
      if (
        local.status === "CANCELLED" &&
        rescue.status !== "CANCELLED"
      ) {
        continue;
      }

      await tx.runAsync(
        `
        INSERT INTO report_status_cache (
          owner_user_id,
          report_type,
          local_id,
          server_id,
          trekking_server_id,
          remote_status,
          remote_updated_at,
          fetched_at
        )
        VALUES (?, 'rescue', ?, ?, ?, ?, ?, ?)
        ON CONFLICT (
          owner_user_id,
          report_type,
          local_id
        )
        DO UPDATE SET
          server_id = excluded.server_id,
          trekking_server_id = excluded.trekking_server_id,
          remote_status = excluded.remote_status,
          remote_updated_at = excluded.remote_updated_at,
          fetched_at = excluded.fetched_at;
        `,
        [
          owner,
          local.local_id,
          rescue.id,
          rescue.trekking_id,
          rescue.status,
          rescue.finished_at,
          new Date().toISOString(),
        ],
      );

      saved += 1;
    }
  });

  return saved;
}
