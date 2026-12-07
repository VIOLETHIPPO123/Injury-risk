import { acwrDistance, calculateAcwr, riskLevel, tierRank } from "./acwr";
import { injuryPhrase, injuryTag, isInjured } from "./availability";
import { compareRisk } from "./sortByRisk";

function stats(player) {
  const acwr = calculateAcwr(player.snapsLastGame, player.snapsLast4Games);
  return {
    acwr,
    risk: riskLevel(acwr),
    injured: isInjured(player),
    tag: injuryTag(player),
    lastGame: player.snapsLastGame,
    average: player.snapsLast4Games ? Math.round(player.snapsLast4Games / 4) : null,
  };
}

// The column to highlight as riskier when one player is injured and the other isn't: the
// injured one. undefined when that doesn't decide it.
function injuredColumn(a, b) {
  if (a.injured === b.injured) return undefined;
  return a.injured ? 0 : 1;
}

// 0 when the first score is riskier, 1 when the second is, null when level or unknown.
function riskierOf(first, second) {
  if (first === null || second === null || first === second) return null;
  return first > second ? 0 : 1;
}

function formatNumber(value) {
  return value === null ? "—" : value.toFixed(2);
}

// Which column is the safer start (0 or 1), or null when it's a tie or can't be called.
export function saferColumn(first, second) {
  const a = stats(first);
  const b = stats(second);
  if (a.injured !== b.injured) return a.injured ? 1 : 0;
  if (a.injured || a.acwr === null || b.acwr === null) return null;
  const order = compareRisk(a.acwr, b.acwr);
  return order === 0 ? null : order > 0 ? 1 : 0;
}

// The four rows of the side-by-side view. `riskier` is the column (0 or 1) to highlight, or null.
// An injured player shows his tag ("OUT: Hamstring") instead of an ACWR and a risk tier, and is
// the riskier of the two in those rows.
export function comparisonRows(first, second) {
  const a = stats(first);
  const b = stats(second);
  const injured = injuredColumn(a, b);
  const both = a.injured && b.injured;

  return [
    {
      label: "ACWR",
      values: [a.tag ?? formatNumber(a.acwr), b.tag ?? formatNumber(b.acwr)],
      riskier: both ? null : injured ?? riskierOf(acwrDistance(a.acwr), acwrDistance(b.acwr)),
    },
    {
      label: "Risk tier",
      values: [a.injured ? "Injured" : a.risk.label, b.injured ? "Injured" : b.risk.label],
      riskier: both ? null : injured ?? riskierOf(tierRank(a.risk), tierRank(b.risk)),
    },
    // Snap counts aren't risk on their own (ACWR is), so they're never marked.
    {
      label: "Snaps last game",
      values: [String(a.lastGame), String(b.lastGame)],
      riskier: null,
    },
    {
      label: "4-game avg snaps",
      values: [a.average === null ? "—" : String(a.average), b.average === null ? "—" : String(b.average)],
      riskier: null,
    },
  ];
}

// Uses the shared risk rule (compareRisk). Equal risk is a tie here, not an order by name. An
// injured player never wins: the healthy one is the safer start, and two injured players are
// neither.
export function compareVerdict(first, second) {
  const a = stats(first);
  const b = stats(second);

  if (a.injured && b.injured) return "Neither is expected to play.";
  if (a.injured) return `Safer start: ${second.name}. ${first.name} ${injuryPhrase(first)}.`;
  if (b.injured) return `Safer start: ${first.name}. ${second.name} ${injuryPhrase(second)}.`;
  if (a.acwr === null || b.acwr === null) return "Not enough data to call it.";

  const order = compareRisk(a.acwr, b.acwr);
  if (order === 0) return "Too close to call.";

  const safer = order > 0 ? second : first;
  return `Safer start: ${safer.name}.`;
}
