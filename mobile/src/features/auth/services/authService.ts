import api from "../../../api/client";


import type {
  LoginRequest,
  RefreshTokenRequest,
  RegisterRequest,
  RegisterResponse,
  TokenResponse,
} from "../types";


export async function login(
  credentials: LoginRequest,
): Promise<TokenResponse> {
  const response = await api.post<TokenResponse>(
    "/token/",
    credentials,
  );

  return response.data;
}

export async function refreshToken(
  data: RefreshTokenRequest,
): Promise<TokenResponse> {
  const response = await api.post<TokenResponse>(
    "/token/refresh/",
    data,
  );

  return response.data;
}



export async function register(
  data: RegisterRequest,
): Promise<RegisterResponse> {
  const response = await api.post<RegisterResponse>(
    "/register/",
    data,
  );

  return response.data;
}

export interface PrivacyStatus {
  current_version: string;
  accepted_version: string;
  accepted_at: string | null;
}

export async function getPrivacyStatus(): Promise<PrivacyStatus> {
  return (await api.get<PrivacyStatus>("/privacy/acceptance/")).data;
}

export async function acceptPrivacy(version: string): Promise<PrivacyStatus> {
  return (await api.post<PrivacyStatus>("/privacy/acceptance/", {
    privacy_accepted: true,
    privacy_policy_version: version,
  })).data;
}
