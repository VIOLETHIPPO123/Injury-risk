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

// The tag shown in place of the ACWR: "IR", or the status and injury, e.g. "OUT: Hamstring".
// null for a player who isn't injured.
export function injuryTag(player) {
  if (!isInjured(player)) return null;
  const availability = availabilityOf(player);
  if (availability === AVAILABILITY.IR || !player.injury) return availability;
  return `${availability}: ${player.injury}`;
}

// What the "Q" badge says to a screen reader: "Questionable: Knee".
export function questionableLabel(player) {
  return player.injury ? `Questionable: ${player.injury}` : "Questionable";
}
