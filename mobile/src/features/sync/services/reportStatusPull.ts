
import { getDatabase } from "@/features/trekking/storage/database";

import { cachePublicMessages } from "./reportPublicMessageCache";

import {
  fetchMyIncidentStatuses,
  fetchMyRescueStatuses,
} from "./reportStatusService";

import {
  cacheMyIncidentStatuses,
  cacheMyRescueStatuses,
} from "./reportStatusCache";

import { withSyncLock } from "./syncLock";

export interface ReportStatusPullResult {
  saved: number;
  failed: number;
  errors: string[];
}

interface TableRow {
  name: string;
}

async function tableExists(
  tableName: string,
): Promise<boolean> {
  const db = await getDatabase();

  const row = await db.getFirstAsync<TableRow>(
    `
    SELECT name
    FROM sqlite_master
    WHERE type = 'table'
      AND name = ?
    LIMIT 1;
    `,
    [tableName],
  );

  return row !== null;
}

export async function pullReportStatuses(
  ownerUserId: string,
  shouldContinue: () => boolean = () => true,
): Promise<ReportStatusPullResult> {
  const owner = ownerUserId.trim();

  if (!/^[1-9]\d*$/.test(owner)) {
    throw new Error("Usuario no válido.");
  }

  return withSyncLock("report-status-pull", async () => {
    const result: ReportStatusPullResult = {
      saved: 0,
      failed: 0,
      errors: [],
    };

    if (!shouldContinue()) {
      return result;
    }

    // INCIDENTES
    try {
      if (await tableExists("local_incidents")) {
        const incidents = await fetchMyIncidentStatuses();

        if (!shouldContinue()) {
          return result;
        }

        result.saved += await cacheMyIncidentStatuses(
          owner,
          incidents,
        );
        await cachePublicMessages(
  owner,
  "incident",
  incidents,
);
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Error desconocido.";

      result.failed += 1;
      result.errors.push(`Incidentes: ${message}`);

      console.warn(
        "[Hito Pull] Error consultando incidentes:",
        message,
      );
    }

    if (!shouldContinue()) {
      return result;
    }

    // RESCATES SOS
    try {
      if (await tableExists("local_rescues")) {
        const rescues = await fetchMyRescueStatuses();

        if (!shouldContinue()) {
          return result;
        }

        result.saved += await cacheMyRescueStatuses(
          owner,
          rescues,
        );
        await cachePublicMessages(
        owner,
        "rescue",
        rescues,
        );
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Error desconocido.";

      result.failed += 1;
      result.errors.push(`Rescates: ${message}`);

      console.warn(
        "[Hito Pull] Error consultando rescates:",
        message,
      );
    }

    return result;
  });
}
