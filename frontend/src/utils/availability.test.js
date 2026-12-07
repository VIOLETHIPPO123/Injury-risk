import { describe, expect, it } from "vitest";
import { injuryTag, isInjured, isQuestionable, questionableLabel } from "./availability";

const player = (availability, injury = null) => ({ name: "P", availability, injury });

describe("availability", () => {
  it("counts IR, Out and Doubtful as injured, and nothing else", () => {
    expect(["IR", "OUT", "DOUBTFUL"].map((a) => isInjured(player(a)))).toEqual([true, true, true]);
    expect(["QUESTIONABLE", "AVAILABLE", undefined].map((a) => isInjured(player(a)))).toEqual([false, false, false]);
  });

  it("treats a player with no availability yet as available", () => {
    expect(isInjured({ name: "Old data" })).toBe(false);
    expect(injuryTag({ name: "Old data" })).toBeNull();
  });

  it("tags IR on its own, and Out or Doubtful with the injury", () => {
    expect(injuryTag(player("IR", "Knee"))).toBe("IR");
    expect(injuryTag(player("OUT", "Hamstring"))).toBe("Out · Hamstring");
    expect(injuryTag(player("DOUBTFUL", "Ankle"))).toBe("Doubtful · Ankle");
    expect(injuryTag(player("OUT"))).toBe("Out");
    expect(injuryTag(player("QUESTIONABLE", "Knee"))).toBeNull();
  });

  it("knows a questionable player, and labels his badge", () => {
    expect(isQuestionable(player("QUESTIONABLE", "Knee"))).toBe(true);
    expect(isQuestionable(player("OUT"))).toBe(false);
    expect(questionableLabel(player("QUESTIONABLE", "Knee"))).toBe("Questionable: Knee");
    expect(questionableLabel(player("QUESTIONABLE"))).toBe("Questionable");
  });
});
