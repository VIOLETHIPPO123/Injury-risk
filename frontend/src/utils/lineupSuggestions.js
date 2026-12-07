import { calculateAcwr, riskLevel } from "./acwr";
import { BENCH, isStarterSlot } from "./rosterFormats";
import { injuryTag, isInjured } from "./availability";
import { compareRisk, sortByRisk } from "./sortByRisk";

const acwrOf = (player) => calculateAcwr(player.snapsLastGame, player.snapsLast4Games);

// Suggestions for the starting lineup. `players` each carry the `slot` they fill. Each bench
// player is suggested at most once, and an injured one (IR, Out, Doubtful) never is.
//  - An injured starter: bench him, for the lowest-risk healthy bench player allowed in his
//    slot if there is one.
//  - A high-risk starter: the lowest-risk bench player allowed in his slot who is actually
//    less risky by DEV-89's ranking (compareRisk); none if no one is.
// Returns [{ starter, benchPlayer, text }] (benchPlayer may be null), in the order the
// starters were given.
export function benchSuggestions(players) {
  const bench = players.filter((p) => p.slot === BENCH && !isInjured(p));
  const suggested = new Set();
  const available = (starter) =>
    bench.filter((b) => !suggested.has(b.id) && starter.slot.allowed.includes(b.position));

  return players
    .filter((p) => isStarterSlot(p.slot))
    .flatMap((starter) => {
      if (isInjured(starter)) {
        const [benchPlayer = null] = sortByRisk(available(starter), "asc");
        if (benchPlayer) suggested.add(benchPlayer.id);
        const bench = `Bench ${starter.name} (${injuryTag(starter)})`;
        return [
          {
            starter,
            benchPlayer,
            text: benchPlayer ? `${bench} and start ${benchPlayer.name}.` : `${bench}.`,
          },
        ];
      }
      if (riskLevel(acwrOf(starter)).tier !== "high") return [];

      const safer = available(starter).filter(
        (b) => acwrOf(b) !== null && compareRisk(acwrOf(b), acwrOf(starter)) < 0,
      );
      if (safer.length === 0) return [];

      const [benchPlayer] = sortByRisk(safer, "asc");
      suggested.add(benchPlayer.id);
      return [
        {
          starter,
          benchPlayer,
          text: `Consider starting ${benchPlayer.name} over ${starter.name}.`,
        },
      ];
    });
}
