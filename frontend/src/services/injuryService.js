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

// How current the data is (GET /data-freshness): { snapsSeason, snapsWeek, injurySeason,
// injuryWeek }, each null before its first load.
export async function getDataFreshness() {
  const response = await fetch(`${API_BASE_URL}/data-freshness`);
  if (!response.ok) throw new Error(`GET /data-freshness failed with status ${response.status}`);
  return response.json();
}

// "Snaps through week 12 · Week 13 injury report", or null when neither is known.
export function describeFreshness(freshness) {
  if (!freshness) return null;
  const parts = [];
  if (freshness.snapsWeek) parts.push(`Snaps through week ${freshness.snapsWeek}`);
  if (freshness.injuryWeek) parts.push(`Week ${freshness.injuryWeek} injury report`);
  return parts.length ? parts.join(" · ") : null;
}
