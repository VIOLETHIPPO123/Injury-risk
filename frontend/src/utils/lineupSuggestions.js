import { calculateAcwr, riskLevel } from "./acwr";
import { BENCH, IR, isStarterSlot } from "./rosterFormats";
import { injuryPhrase, injuryTag, isInjured } from "./availability";
import { compareRisk, sortByRisk } from "./sortByRisk";

const acwrOf = (player) => calculateAcwr(player.snapsLastGame, player.snapsLast4Games);

// Suggestions for the lineup. `players` each carry the `slot` they fill; `irOpen` is how many IR
// spots are free. Each bench player is suggested at most once, and an injured one (IR, Out,
// Doubtful) never is.
//  - An injured player, starter or bench, when an IR spot is free: move him to IR (and, for a
//    starter, start the lowest-risk healthy bench player allowed in his slot).
//  - An injured starter with no IR spot free: bench him for that bench player, if there is one.
//  - A high-risk starter: the lowest-risk bench player allowed in his slot who is actually less
//    risky by DEV-89's ranking (compareRisk); none if no one is.
// Returns [{ starter, benchPlayer, text, moves }] in the order the players were given. `moves`
// are what "Apply" does, in order: [{ playerId, spotId }].
export function benchSuggestions(players, { irOpen = 0 } = {}) {
  const bench = players.filter((p) => p.slot === BENCH && !isInjured(p));
  const suggested = new Set();
  let freeIr = irOpen;
  const replacementFor = (starter) => {
    const [found = null] = sortByRisk(
      bench.filter((b) => !suggested.has(b.id) && starter.slot.allowed.includes(b.position)),
      "asc",
    );
    if (found) suggested.add(found.id);
    return found;
  };

  return players.flatMap((player) => {
    const starting = isStarterSlot(player.slot);
    if (isInjured(player) && (starting || player.slot === BENCH)) {
      if (freeIr > 0) {
        freeIr--;
        const benchPlayer = starting ? replacementFor(player) : null;
        const moves = [{ playerId: player.id, spotId: IR.id }];
        let text = `Move ${player.name} to IR: he ${injuryPhrase(player)}.`;
        if (benchPlayer) {
          moves.push({ playerId: benchPlayer.id, spotId: player.slot.id });
          text = `Move ${player.name} to IR (he ${injuryPhrase(player)}) and start ${benchPlayer.name}.`;
        }
        return [{ starter: player, benchPlayer, text, moves }];
      }
      if (!starting) return [];
      const benchPlayer = replacementFor(player);
      const bench = `Bench ${player.name} (${injuryTag(player)})`;
      return [
        {
          starter: player,
          benchPlayer,
          text: benchPlayer ? `${bench} and start ${benchPlayer.name}.` : `${bench}.`,
          moves: benchPlayer
            ? [{ playerId: benchPlayer.id, spotId: player.slot.id }]
            : [{ playerId: player.id, spotId: BENCH.id }],
        },
      ];
    }
    if (!starting || riskLevel(acwrOf(player)).tier !== "high") return [];

    const safer = bench.filter(
      (b) =>
        !suggested.has(b.id) &&
        player.slot.allowed.includes(b.position) &&
        acwrOf(b) !== null &&
        compareRisk(acwrOf(b), acwrOf(player)) < 0,
    );
    if (safer.length === 0) return [];

    const [benchPlayer] = sortByRisk(safer, "asc");
    suggested.add(benchPlayer.id);
    return [
      {
        starter: player,
        benchPlayer,
        text: `Consider starting ${benchPlayer.name} over ${player.name}.`,
        moves: [{ playerId: benchPlayer.id, spotId: player.slot.id }],
      },
    ];
  });
}
