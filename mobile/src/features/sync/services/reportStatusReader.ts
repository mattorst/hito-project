
import { getDatabase } from "@/features/trekking/storage/database";

import {
  initializeReportStatusCache,
} from "./reportStatusCache";

import {
  initializePublicMessageCache,
} from "./reportPublicMessageCache";

// ---------------------------------------------------------
// TIPOS
// ---------------------------------------------------------

export type ReportKind = "incident" | "rescue";

export interface TrackedPublicMessage {
  id: number;
  message: string;
  created_at: string;
}

export interface TrackedReport {
  local_id: string;
  kind: ReportKind;
  trekking_local_id: string;
  title: string;
  description: string | null;
  occurred_at: string;
  local_status: string;
  sync_status: string;
  remote_status: string | null;
  remote_updated_at: string | null;
  fetched_at: string | null;
  public_messages: TrackedPublicMessage[];
}

// Las consultas originales de SQLite no incluyen
// directamente la lista de mensajes públicos.

type TrackedReportRow = Omit<
  TrackedReport,
  "public_messages"
>;

interface CachedPublicMessageRow {
  report_type: ReportKind;
  local_id: string;
  message_id: number;
  message: string;
  created_at: string;
}

interface TableNameRow {
  name: string;
}

// ---------------------------------------------------------
// VERIFICAR EXISTENCIA DE TABLAS
// ---------------------------------------------------------

async function hasTable(
  name: string,
): Promise<boolean> {
  const db = await getDatabase();

  const row = await db.getFirstAsync<TableNameRow>(
    `
      SELECT name
      FROM sqlite_master
      WHERE type = 'table'
        AND name = ?
      LIMIT 1;
    `,
    [name],
  );

  return row !== null;
}

// ---------------------------------------------------------
// CONSULTAR REPORTES DEL EXCURSIONISTA
// ---------------------------------------------------------

export async function getTrackedReports(
  ownerUserId: string,
): Promise<TrackedReport[]> {
  const owner = ownerUserId.trim();

  if (!/^[1-9]\d*$/.test(owner)) {
    throw new Error(
      "No fue posible identificar la cuenta.",
    );
  }

  // -------------------------------------------------------
  // INICIALIZAR CACHÉS
  // -------------------------------------------------------
  // La caché de estados y la de mensajes públicos
  // se mantienen separadas.
  //
  // No se modifican los registros originales
  // ni sus estados de sincronización.

  await initializeReportStatusCache();
  await initializePublicMessageCache();

  const db = await getDatabase();

  const reports: TrackedReport[] = [];

  // -------------------------------------------------------
  // INCIDENTES LOCALES
  // -------------------------------------------------------

  if (await hasTable("local_incidents")) {
    const incidents =
      await db.getAllAsync<TrackedReportRow>(
        `
          SELECT
            i.local_id,
            'incident' AS kind,
            i.trekking_local_id,
            i.incident_type AS title,
            i.description,
            i.reported_at AS occurred_at,
            '' AS local_status,
            i.sync_status,
            c.remote_status,
            c.remote_updated_at,
            c.fetched_at

          FROM local_incidents i

          INNER JOIN local_trekkings t
            ON t.local_id = i.trekking_local_id

          LEFT JOIN report_status_cache c
            ON c.local_id = i.local_id
           AND c.owner_user_id = i.owner_user_id
           AND c.report_type = 'incident'
           AND c.trekking_server_id = t.server_id

          WHERE i.owner_user_id = ?
            AND t.owner_user_id = ?;
        `,
        [owner, owner],
      );

    // Los mensajes se incorporan después
    // desde su propia tabla SQLite.

    reports.push(
      ...incidents.map((incident) => ({
        ...incident,
        public_messages: [],
      })),
    );
  }

  // -------------------------------------------------------
  // SOLICITUDES DE RESCATE SOS
  // -------------------------------------------------------

  if (await hasTable("local_rescues")) {
    const rescues =
      await db.getAllAsync<TrackedReportRow>(
        `
          SELECT
            r.local_id,
            'rescue' AS kind,
            r.trekking_local_id,
            'Solicitud SOS' AS title,
            NULL AS description,
            r.requested_at AS occurred_at,
            r.status AS local_status,
            r.sync_status,
            c.remote_status,
            c.remote_updated_at,
            c.fetched_at

          FROM local_rescues r

          INNER JOIN local_trekkings t
            ON t.local_id = r.trekking_local_id

          LEFT JOIN report_status_cache c
            ON c.local_id = r.local_id
           AND c.owner_user_id = r.owner_user_id
           AND c.report_type = 'rescue'
           AND c.trekking_server_id = t.server_id

          WHERE r.owner_user_id = ?
            AND t.owner_user_id = ?;
        `,
        [owner, owner],
      );

    reports.push(
      ...rescues.map((rescue) => ({
        ...rescue,
        public_messages: [],
      })),
    );
  }

  // -------------------------------------------------------
  // CONSULTAR MENSAJES PÚBLICOS
  // -------------------------------------------------------
  // Solo se recuperan los mensajes asociados
  // a la cuenta autenticada.
  //
  // No se consultan observaciones internas
  // ni motivos de cierre de los rescates.

  const cachedMessages =
    await db.getAllAsync<CachedPublicMessageRow>(
      `
        SELECT
          report_type,
          local_id,
          message_id,
          message,
          created_at

        FROM report_public_messages_cache

        WHERE owner_user_id = ?

        ORDER BY
          created_at ASC,
          message_id ASC;
      `,
      [owner],
    );

  // -------------------------------------------------------
  // AGRUPAR MENSAJES POR REPORTE
  // -------------------------------------------------------
  // Se utiliza el tipo de reporte y su local_id
  // para no mezclar mensajes de incidentes y SOS.

  const messagesByReport = new Map<
    string,
    TrackedPublicMessage[]
  >();

  for (const item of cachedMessages) {
    const key =
      `${item.report_type}:` +
      item.local_id.toLowerCase();

    const messages =
      messagesByReport.get(key) ?? [];

    messages.push({
      id: item.message_id,
      message: item.message,
      created_at: item.created_at,
    });

    messagesByReport.set(
      key,
      messages,
    );
  }

  // -------------------------------------------------------
  // ASOCIAR MENSAJES A INCIDENTES Y RESCATES
  // -------------------------------------------------------
  // Los mensajes solo aparecen cuando el reporte
  // está sincronizado y existe un estado remoto
  // confirmado en la caché.
  //
  // Los reportes pendientes de envío no muestran
  // mensajes del servidor.

  for (const report of reports) {
    const key =
      `${report.kind}:` +
      report.local_id.toLowerCase();

    report.public_messages =
      report.sync_status === "synced" &&
      report.remote_status !== null
        ? messagesByReport.get(key) ?? []
        : [];
  }

  // -------------------------------------------------------
  // ORDENAR REPORTES POR FECHA
  // -------------------------------------------------------
  // Los incidentes y rescates más recientes
  // aparecen primero en la pantalla móvil.

  return reports.sort((a, b) =>
    b.occurred_at.localeCompare(
      a.occurred_at,
    ),
  );
}
