import api from "@/api/client";
import * as SecureStore from "expo-secure-store";

export interface UserProfile {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
}

const cacheKey = (userId: string) => `hito_profile_${userId}`;

function isUserProfile(value: unknown, userId: string): value is UserProfile {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  return (
    String(data.id) === userId &&
    typeof data.username === "string" &&
    typeof data.email === "string" &&
    typeof data.first_name === "string" &&
    typeof data.last_name === "string"
  );
}

export async function getCachedUserProfile(userId: string): Promise<UserProfile | null> {
  try {
    const value = await SecureStore.getItemAsync(cacheKey(userId));
    if (!value) return null;
    const parsed: unknown = JSON.parse(value);
    return isUserProfile(parsed, userId) ? parsed : null;
  } catch {
    return null;
  }
}

export async function getUserProfile(userId: string): Promise<UserProfile> {
  const response = await api.get<UserProfile>("/profile/");
  const profile = response.data;
  if (!isUserProfile(profile, userId)) {
    throw new Error("La API devolvió un perfil que no corresponde a esta sesión.");
  }
  try {
    await SecureStore.setItemAsync(cacheKey(userId), JSON.stringify(profile));
  } catch (error) {
    console.warn("[Hito Perfil] No fue posible almacenar el perfil offline:", error);
  }
  return profile;
}
