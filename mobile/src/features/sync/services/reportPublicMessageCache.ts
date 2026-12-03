
import { getDatabase } from "@/features/trekking/storage/database";

import type {
  RemoteIncidentStatus,
  RemoteRescueStatus,
  RemotePublicMessage,
} from "./reportStatusService";

type ReportType = "incident" | "rescue";

interface MatchingReport {
  local_id: string;
}

let initializationPromise: Promise<void> | null = null;

export async function initializePublicMessageCache(): Promise<void> {
  if (!initializationPromise) {
    initializationPromise = (async () => {
      const db = await getDatabase();

      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS report_public_messages_cache (
          owner_user_id TEXT NOT NULL,
          report_type TEXT NOT NULL
            CHECK (report_type IN ('incident', 'rescue')),
          local_id TEXT NOT NULL,
          message_id INTEGER NOT NULL,
          message TEXT NOT NULL,
          created_at TEXT NOT NULL,

          PRIMARY KEY (
            owner_user_id,
            report_type,
            local_id,
            message_id
          )
        );

        CREATE INDEX IF NOT EXISTS
          idx_report_public_messages_owner
        ON report_public_messages_cache (
          owner_user_id,
          report_type,
          local_id
        );
      `);
    })().catch((error) => {
      initializationPromise = null;
      throw error;
    });
  }

  await initializationPromise;
}

function isValidMessage(
  value: unknown,
): value is RemotePublicMessage {
  if (!value || typeof value !== "object") {
    return false;
  }

  const item = value as Partial<RemotePublicMessage>;

  return (
    Number.isSafeInteger(item.id) &&
    (item.id ?? 0) > 0 &&
    typeof item.message === "string" &&
    item.message.trim().length > 0 &&
    item.message.length <= 1000 &&
    typeof item.created_at === "string" &&
    Number.isFinite(Date.parse(item.created_at))
  );
}

export async function cachePublicMessages(
  ownerUserId: string,
  reportType: ReportType,
  reports: Array<RemoteIncidentStatus | RemoteRescueStatus>,
): Promise<number> {
  const owner = ownerUserId.trim();

  if (!/^[1-9]\d*$/.test(owner)) {
    throw new Error("Usuario no válido.");
  }

  await initializePublicMessageCache();

  const db = await getDatabase();
  let saved = 0;

  await db.withExclusiveTransactionAsync(async (tx) => {
    for (const report of reports) {
      if (
        !report ||
        typeof report.local_id !== "string" ||
        !report.local_id.trim() ||
        !Number.isSafeInteger(report.id) ||
        report.id <= 0 ||
        !Array.isArray(report.public_messages)
      ) {
        continue;
      }

      // Solo aceptamos mensajes de reportes cuyos estados
      // fueron vinculados previamente a esta cuenta y
      // a su trekking correspondiente en SQLite.
      const matching = await tx.getFirstAsync<MatchingReport>(
        `
          SELECT local_id
          FROM report_status_cache
          WHERE owner_user_id = ?
            AND report_type = ?
            AND LOWER(local_id) = LOWER(?)
            AND server_id = ?
            AND trekking_server_id = ?
          LIMIT 1;
        `,
        [
          owner,
          reportType,
          report.local_id,
          report.id,
          report.trekking_id,
        ],
      );

      if (!matching) {
        continue;
      }

      for (const item of report.public_messages) {
        if (!isValidMessage(item)) {
          continue;
        }

        await tx.runAsync(
          `
            INSERT INTO report_public_messages_cache (
              owner_user_id,
              report_type,
              local_id,
              message_id,
              message,
              created_at
            )
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT (
              owner_user_id,
              report_type,
              local_id,
              message_id
            )
            DO UPDATE SET
              message = excluded.message,
              created_at = excluded.created_at;
          `,
          [
            owner,
            reportType,
            matching.local_id,
            item.id,
            item.message,
            item.created_at,
          ],
        );

        saved += 1;
      }
    }
  });

  return saved;
}
