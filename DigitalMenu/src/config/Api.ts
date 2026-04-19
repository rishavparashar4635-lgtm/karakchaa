/// <reference types="vite/client" />

const browserHost =
  typeof window !== "undefined" ? window.location.hostname : "localhost";

const BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
  `http://${browserHost}:5000`;

export const API_DIGITAL_MENU = `${BASE}/api/digital-menu`;
export const API_SETTINGS = `${BASE}/api/settings`;
