
import apiClient from "@/api/client";

export type IncidentReviewStatus =
  | "PENDING"
  | "REVIEWING"
  | "RESOLVED";

export type RescueRemoteStatus =
  | "ACTIVE"
  | "COMPLETED"
  | "CANCELLED";

export interface RemotePublicMessage {
  id: number;
  message: string;
  created_at: string;
}

export interface RemoteIncidentStatus {
  id: number;
  local_id: string | null;
  trekking_id: number;
  incident_type: string;
  registered_at: string;
  status: IncidentReviewStatus;
  updated_at: string | null;
  public_messages: RemotePublicMessage[];
}

export interface RemoteRescueStatus {
  id: number;
  local_id: string | null;
  trekking_id: number;
  status: RescueRemoteStatus;
  started_at: string;
  finished_at: string | null;
  public_messages: RemotePublicMessage[];
}

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

function validateResponse<T>(
  response: ApiResponse<T[]>,
): T[] {
  if (
    response?.success !== true ||
    !Array.isArray(response.data)
  ) {
    throw new Error(
      "Django no devolvió una lista válida de reportes.",
    );
  }

  return response.data;
}

export async function fetchMyIncidentStatuses():
  Promise<RemoteIncidentStatus[]> {
  const response = await apiClient.get<
    ApiResponse<RemoteIncidentStatus[]>
  >("/incidents/my-statuses/");

  return validateResponse(response.data);
}

export async function fetchMyRescueStatuses():
  Promise<RemoteRescueStatus[]> {
  const response = await apiClient.get<
    ApiResponse<RemoteRescueStatus[]>
  >("/rescues/my-statuses/");

  return validateResponse(response.data);
}
