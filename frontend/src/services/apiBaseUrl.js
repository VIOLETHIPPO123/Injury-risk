// The backend's address, for every service. Vite fills VITE_API_URL in when it builds (or starts)
// the app; without it, the backend on this computer. A trailing slash is dropped, because paths
// start with one.
export const API_BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:8080").replace(/\/+$/, "");
