import axios from "axios";
import { API_URL } from "../constants/api";

const configuredUrl = API_URL.trim();
const baseURL = configuredUrl
  ? `${configuredUrl.replace(/\/+$/, "")}/`
  : "";

if (!/^https?:\/\/[^/]+\/api\/$/i.test(baseURL)) {
  throw new Error("Configura EXPO_PUBLIC_API_URL con la URL de Django terminada en /api/.");
}
if (!__DEV__ && !baseURL.startsWith("https://")) {
  throw new Error("Hito requiere una API HTTPS en producción.");
}

const api = axios.create({
  baseURL,
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

export const clearApiAuthHeader = () => {
  delete api.defaults.headers.common["Authorization"];
};

export default api;