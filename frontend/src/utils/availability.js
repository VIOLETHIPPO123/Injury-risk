// A player's availability, as GET /players sends it (see the backend's Availability). Older data
// with none counts as AVAILABLE.
export const AVAILABILITY = {
  AVAILABLE: "AVAILABLE",
  QUESTIONABLE: "QUESTIONABLE",
  DOUBTFUL: "DOUBTFUL",
  OUT: "OUT",
  IR: "IR",
};

const INJURED = new Set([AVAILABILITY.IR, AVAILABILITY.OUT, AVAILABILITY.DOUBTFUL]);

export function availabilityOf(player) {
  return player?.availability ?? AVAILABILITY.AVAILABLE;
}

// IR, Out or Doubtful: not expected to play, so he shows a tag instead of an ACWR and is treated
// as unavailable, not as low-risk.
export function isInjured(player) {
  return INJURED.has(availabilityOf(player));
}

// Questionable: keeps his ACWR, with a small "Q" badge.
export function isQuestionable(player) {
  return availabilityOf(player) === AVAILABILITY.QUESTIONABLE;
}

const WORDS = { IR: "IR", OUT: "Out", DOUBTFUL: "Doubtful", QUESTIONABLE: "Questionable" };

// The tag shown in place of the ACWR: "IR", or the status and injury, e.g. "Out · Hamstring".
// null for a player who isn't injured.
export function injuryTag(player) {
  if (!isInjured(player)) return null;
  const word = WORDS[availabilityOf(player)];
  return player.injury && word !== "IR" ? `${word} · ${player.injury}` : word;
}

// The questionable tag: "Q · Knee", and its full form for screen readers, "Questionable: Knee".
export function questionableTag(player) {
  return player.injury ? `Q · ${player.injury}` : "Q";
}

export function questionableLabel(player) {
  return player.injury ? `Questionable: ${player.injury}` : "Questionable";
}

// How a sentence says it: "is on injured reserve", "is out (hamstring)", "is doubtful (ankle)".
export function injuryPhrase(player) {
  const availability = availabilityOf(player);
  if (availability === AVAILABILITY.IR) return "is on injured reserve";
  const status = WORDS[availability].toLowerCase();
  return player.injury ? `is ${status} (${player.injury.toLowerCase()})` : `is ${status}`;
}
