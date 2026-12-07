import { apiFetch } from "./apiFetch";

// Admin only. Tells the backend to reload players and snap counts from nflverse now, instead
// of waiting for Tuesday's run. Resolves once both have finished (a few seconds) with what
// each did: { players: { added, updated, ... }, workloads: { added, updated, ... } }.
// The backend checks the role itself: anyone else gets a 403, which rejects here.
export async function refreshPlayerData() {
  const response = await apiFetch("/admin/players/refresh", { method: "POST" });
  if (!response.ok) {
    // The backend explains a rejection in { error }, e.g. "Admins only".
    let reason;
    try {
      reason = (await response.json())?.error;
    } catch {
      // No JSON body: the status alone will have to do.
    }
    throw new Error(reason ?? `Refresh failed with status ${response.status}`);
  }
  return response.json();
}

// The backend explains a rejection in { error }; otherwise the status has to do.
async function failure(response, what) {
  let reason;
  try {
    reason = (await response.json())?.error;
  } catch {
    // No JSON body.
  }
  return new Error(reason ?? `${what} failed with status ${response.status}`);
}

// Admin only. Rosters of users inactive for more than `days` days, longest inactive first:
// [{ profileId, lastActiveAt, rosterSize, formatId }].
export async function getInactiveRosters(days) {
  const response = await apiFetch(`/admin/rosters/inactive?days=${encodeURIComponent(days)}`);
  if (!response.ok) throw await failure(response, "Loading inactive rosters");
  return response.json();
}

// Admin only. Deletes one inactive user's roster (not their account). The backend refuses (409)
// if they've been active in the last `days` days. Resolves to { profileId, entriesDeleted }.
export async function deleteInactiveRoster(profileId, days) {
  const response = await apiFetch(
    `/admin/rosters/${encodeURIComponent(profileId)}?days=${encodeURIComponent(days)}`,
    { method: "DELETE" },
  );
  if (!response.ok) throw await failure(response, "Deleting the roster");
  return response.json();
}
