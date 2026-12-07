import { API_BASE_URL } from "./apiBaseUrl";

// Fetches a player's injury history from GET /players/{id}/injuries, newest first.
export async function getInjuries(playerId) {
  const response = await fetch(`${API_BASE_URL}/players/${playerId}/injuries`);
  if (!response.ok) {
    throw new Error(`GET /players/${playerId}/injuries failed with status ${response.status}`);
  }
  return response.json();
}

// The week of the newest injury report the backend has (GET /injuries/latest-report):
// { season, week }, or null before any report is stored (204).
export async function getLatestInjuryReport() {
  const response = await fetch(`${API_BASE_URL}/injuries/latest-report`);
  if (response.status === 204) return null;
  if (!response.ok) {
    throw new Error(`GET /injuries/latest-report failed with status ${response.status}`);
  }
  return response.json();
}
