// ACWR (Acute:Chronic Workload Ratio) compares the most recent game's workload
// against the average of the last four. Roughly 1.0 means "business as usual";
// a big spike is the classic soft-tissue injury warning sign.
export function calculateAcwr(snapsLastGame, snapsLast4Games) {
  const chronic = snapsLast4Games / 4;
  if (!chronic) return null;
  return snapsLastGame / chronic;
}

// tier drives both the text color and the card's background tint. Below 0.8 is its own
// "light" tier, in a cool color: a player working less than usual isn't the same warning as
// one working more. An ACWR of 0 means he didn't play the last game at all.
export function riskLevel(acwr) {
  if (acwr === null) return { label: "No data", tier: "unknown" };
  if (acwr === 0) return { label: "Didn't play last game", tier: "light" };
  if (acwr < 0.8) return { label: "Light workload", tier: "light" };
  if (acwr <= 1.3) return { label: "Normal workload", tier: "low" };
  if (acwr <= 1.5) return { label: "Slightly elevated", tier: "medium" };
  return { label: "Spiking — high risk", tier: "high" };
}

// Light and elevated are both cautionary, from opposite sides, so they rank the same.
const TIER_RANK = { low: 0, light: 1, medium: 1, high: 2 };

// Higher is riskier; null for "unknown". Used with acwrDistance to break ties within a tier.
export function tierRank(risk) {
  return TIER_RANK[risk.tier] ?? null;
}

// How far a workload is from "business as usual" (1.0), in either direction.
export function acwrDistance(acwr) {
  return acwr === null ? null : Math.abs(acwr - 1);
}

export const WEEK_TYPES = { PLAYED: "PLAYED", MISSED: "MISSED", BYE: "BYE" };

// What a week was, from GET /players/{id}/workload's type, or from its snaps if it has none:
// no snaps is a bye, 0 snaps a game the player missed.
function typeOf({ type, snaps }) {
  if (type) return type;
  if (snaps === null || snaps === undefined) return WEEK_TYPES.BYE;
  return snaps === 0 ? WEEK_TYPES.MISSED : WEEK_TYPES.PLAYED;
}

// One ACWR per week from a player's season ([{ week, snaps, type }] in week order, as
// GET /players/{id}/workload sends it: PLAYED, MISSED with 0 snaps, or BYE with none). Returns
// every week from the first listed to the last, a week that isn't listed being a bye. Each
// game is scored the way calculateAcwr scores the player page: that game's snaps against the
// average of the last four games, including it. A missed game counts as a game with 0 snaps,
// so the first game back shows the spike. A bye isn't a game: it comes back as
// { week, snaps: null, type: "BYE", acwr: null }, a gap. Games before the player has four have
// a null acwr too.
export function weeklyAcwr(games) {
  const byWeek = new Map(games.map((game) => [game.week, game]));
  const listed = [...byWeek.keys()];
  if (listed.length === 0) return [];
  const firstWeek = Math.min(...listed);
  const lastWeek = Math.max(...listed);
  const played = [];
  const weeks = [];

  for (let week = firstWeek; week <= lastWeek; week++) {
    const game = byWeek.get(week);
    const type = game ? typeOf(game) : WEEK_TYPES.BYE;
    if (type === WEEK_TYPES.BYE) {
      weeks.push({ week, snaps: null, type, acwr: null });
      continue;
    }
    const snaps = type === WEEK_TYPES.MISSED ? 0 : game.snaps;
    played.push(snaps);
    const lastFour = played.length >= 4 ? played.slice(-4).reduce((sum, s) => sum + s, 0) : null;
    weeks.push({ week, snaps, type, acwr: lastFour === null ? null : calculateAcwr(snaps, lastFour) });
  }
  return weeks;
}
