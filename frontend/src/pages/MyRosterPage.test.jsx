import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import MyRosterPage from "./MyRosterPage";
import { placeEntries } from "../utils/rosterFormats";
import { lineupFormat, LINEUP_FORMATS } from "../utils/rosterFormats.fixture";

// ACWR = last game ÷ (last four ÷ 4).
const player = (id, name, position, snapsLastGame = 60, snapsLast4Games = 240) => ({
  id, name, team: "DAL", position, snapsLastGame, snapsLast4Games,
});
const PRESCOTT = player(7, "Dak Prescott", "QB"); // 1.0, Normal
const WILLIAMS = player(8, "Javonte Williams", "RB", 80, 200); // 1.6, Spiking — high risk
const LUEPKE = player(9, "Hunter Luepke", "FB", 50, 200); // 1.0, Normal
const LAMB = player(10, "CeeDee Lamb", "WR");

const entry = (id, playerId, slot, note = "") => ({ id, playerId, slot, note });

// Where a player is unless a test says otherwise: their own position's starting slot.
const STARTING_SLOT = { QB: "QB", RB: "RB", FB: "RB", WR: "WR", TE: "TE", PK: "K" };

// Renders the page the way App does: spots come from placeEntries for the format.
// `slotOf` (player id -> backend slot, e.g. "RB" or "BENCH") overrides where players are.
function renderPage({ formatId = "espn-standard", roster = [PRESCOTT], slotOf = {}, notes = {}, ...overrides } = {}) {
  const entries = roster.map((p, i) =>
    entry(i + 1, p.id, slotOf[p.id] ?? STARTING_SLOT[p.position], notes[p.id] ?? ""));
  const props = {
    entries,
    players: roster,
    formats: LINEUP_FORMATS,
    formatId,
    slots: placeEntries(lineupFormat(formatId), entries),
    limit: 16,
    onFormatChange: vi.fn(),
    onMove: vi.fn(),
    onUpdate: vi.fn().mockResolvedValue(true),
    onRemove: vi.fn(),
    ...overrides,
  };
  render(<MyRosterPage {...props} />);
  return props;
}

function slotLabels(listName) {
  const list = screen.getByRole("list", { name: listName });
  return within(list)
    .queryAllByRole("listitem")
    .map((li) => li.querySelector(".slot").textContent);
}

// Empty spots: each empty starting slot says "Empty"; empty bench and IR spots share one row,
// "6 empty bench spots".
function openCount(listName) {
  const list = within(screen.getByRole("list", { name: listName }));
  const together = list.queryByText(/^\d+ empty (bench|IR) spots?$/)?.textContent;
  return list.queryAllByText("Empty").length + (together ? Number.parseInt(together, 10) : 0);
}

// Every spot in a list, filled or empty.
function spotCount(listName) {
  const list = within(screen.getByRole("list", { name: listName }));
  const filled = list.queryAllByRole("listitem").filter((li) => !li.querySelector(".lineup-open"));
  return filled.length + openCount(listName);
}

// Picks a slot for a player, then presses Move.
function moveTo(playerName, slotId) {
  const select = screen.getByRole("combobox", { name: `Move ${playerName}` });
  fireEvent.change(select, { target: { value: slotId } });
  fireEvent.click(within(select.closest(".my-roster-move")).getByRole("button", { name: "Move" }));
}

// ---------- Notes, removing, and the empty roster (kept from the old page) ----------

test("renders each rostered player with its note", () => {
  renderPage({ notes: { 7: "Monitor snaps" } });

  expect(screen.getByText("Dak Prescott")).toBeInTheDocument();
  expect(screen.getByText("Monitor snaps")).toBeInTheDocument();
});

test("shows an empty message when nothing is on the roster, with every slot open", () => {
  renderPage({ roster: [] });

  expect(screen.getByText(/Your roster is empty/)).toBeInTheDocument();
  expect(openCount("Starters")).toBe(9);
});

test("editing a note and saving calls onUpdate with the entry id and new note", async () => {
  const { onUpdate } = renderPage({ notes: { 7: "Monitor snaps" } });

  fireEvent.click(screen.getByText("Edit note"));
  fireEvent.change(screen.getByLabelText("Note"), { target: { value: "Snap share dropping" } });
  fireEvent.click(screen.getByText("Save"));

  expect(onUpdate).toHaveBeenCalledWith(1, "Snap share dropping");
  expect(await screen.findByText("Edit note")).toBeInTheDocument();
});

test("clicking Remove calls onRemove with the entry id", () => {
  const { onRemove } = renderPage();

  fireEvent.click(screen.getByText("Remove"));

  expect(onRemove).toHaveBeenCalledWith(1);
});

test("shows how full the roster is, and each player's risk tier", () => {
  renderPage();

  expect(screen.getByText("1 / 16 players")).toBeInTheDocument();
  expect(screen.getByText("ACWR 1.00 · Normal workload")).toBeInTheDocument();
});

test("players on IR don't count toward the roster limit", () => {
  renderPage({ roster: [PRESCOTT, LAMB], slotOf: { 10: "IR" } });

  expect(screen.getByText("1 / 16 players")).toBeInTheDocument();
});

// ---------- Layout per format ----------

describe("the lineup matches the selected format", () => {
  test("ESPN Standard: 9 starting slots, 7 bench spots and 1 IR, empty ones shown as open", () => {
    renderPage({ formatId: "espn-standard", roster: [PRESCOTT] });

    expect(slotLabels("Starters")).toEqual(["QB", "RB", "RB", "WR", "WR", "TE", "K", "DEF", "FLEX"]);
    expect(openCount("Starters")).toBe(8);
    expect(spotCount("Bench")).toBe(7);
    expect(openCount("Bench")).toBe(7);
    expect(spotCount("IR")).toBe(1);
    expect(openCount("IR")).toBe(1);
  });

  test("Yahoo Standard: 9 starting slots, 6 bench spots and 2 IR", () => {
    renderPage({ formatId: "yahoo-standard", roster: [] });

    expect(slotLabels("Starters")).toEqual(["QB", "RB", "RB", "WR", "WR", "TE", "K", "DEF", "FLEX"]);
    expect(spotCount("Bench")).toBe(6);
    expect(spotCount("IR")).toBe(2);
  });

  test("Sleeper Default: two FLEX slots, 5 bench spots and no IR", () => {
    renderPage({ formatId: "sleeper-default", roster: [] });

    expect(slotLabels("Starters")).toEqual(["QB", "RB", "RB", "WR", "WR", "TE", "K", "DEF", "FLEX", "FLEX"]);
    expect(spotCount("Bench")).toBe(5);
    expect(spotCount("IR")).toBe(0);
  });

  test("a benched player fills a bench spot, and the position shows when the slot doesn't say it", () => {
    renderPage({ slotOf: { 7: "BENCH" } });

    expect(openCount("Starters")).toBe(9);
    expect(openCount("Bench")).toBe(6);
    const bench = screen.getByRole("list", { name: "Bench" });
    expect(within(bench).getByText("Dak Prescott")).toBeInTheDocument();
    expect(within(bench).getByText("QB", { selector: ".position" })).toBeInTheDocument();
  });
});

// ---------- Moving players ----------

describe("moving players", () => {
  test("slots a player's position isn't allowed in are disabled", () => {
    renderPage();

    const options = within(screen.getByRole("combobox", { name: "Move Dak Prescott" })).getAllByRole("option");
    // The allowed slots come first, then every disabled one.
    expect(options.map((o) => o.disabled)).toEqual([false, false, false, true, true, true, true, true, true, true, true]);
    expect(options.slice(0, 3).map((o) => o.textContent)).toEqual(["QB (current)", "Bench", "IR"]);
    expect(options[3].textContent).toBe("RB — empty");
    for (const rbSlot of screen.getAllByRole("option", { name: "RB — empty" })) {
      expect(rbSlot).toBeDisabled();
    }
    expect(screen.getByRole("option", { name: "FLEX — empty" })).toBeDisabled();
  });

  test("a fullback can move into an RB slot or FLEX", () => {
    renderPage({ roster: [LUEPKE], slotOf: { 9: "BENCH" } });

    const select = screen.getByRole("combobox", { name: "Move Hunter Luepke" });
    expect(within(select).getAllByRole("option", { name: "RB — empty" })[0]).toBeEnabled();
    expect(within(select).getByRole("option", { name: "FLEX — empty" })).toBeEnabled();
    expect(within(select).getByRole("option", { name: "QB — empty" })).toBeDisabled();
  });

  test("IR is disabled once it's full", () => {
    renderPage({ roster: [PRESCOTT, LAMB], slotOf: { 10: "IR" } });

    const select = screen.getByRole("combobox", { name: "Move Dak Prescott" });
    expect(within(select).getByRole("option", { name: "IR" })).toBeDisabled();
  });

  test("choosing a slot moves no one until Move is pressed", () => {
    const { onMove } = renderPage();
    const move = within(screen.getByRole("combobox", { name: "Move Dak Prescott" }).closest(".my-roster-move"))
      .getByRole("button", { name: "Move" });

    expect(move).toBeDisabled();
    fireEvent.change(screen.getByRole("combobox", { name: "Move Dak Prescott" }), { target: { value: "BN" } });
    expect(onMove).not.toHaveBeenCalled();
    fireEvent.click(move);

    expect(onMove).toHaveBeenCalledWith(7, "BN");
  });

  test("an empty starting slot offers to find a player for it", () => {
    const onFindPlayers = vi.fn();
    renderPage({ onFindPlayers });

    fireEvent.click(screen.getAllByRole("button", { name: "Find a RB" })[0]);
    expect(onFindPlayers).toHaveBeenCalledWith(["RB", "FB"]);
    fireEvent.click(screen.getByRole("button", { name: "Find a player" }));
    expect(onFindPlayers).toHaveBeenLastCalledWith(["RB", "FB", "WR", "TE"]);
  });
});

// ---------- Changing the format ----------

describe("changing the format", () => {
  test("lists the three formats from the backend", () => {
    renderPage();

    const options = within(screen.getByLabelText("Format")).getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["ESPN Standard", "Yahoo Standard", "Sleeper Default"]);
  });

  test("shows a loading message until the formats arrive", () => {
    renderPage({ formats: [] });

    expect(screen.getByText("Loading roster formats…")).toBeInTheDocument();
    expect(screen.queryByLabelText("Format")).not.toBeInTheDocument();
  });

  test("asks for confirmation that every player will move to the bench", () => {
    const { onFormatChange } = renderPage();

    fireEvent.change(screen.getByLabelText("Format"), { target: { value: "yahoo-standard" } });

    const dialog = screen.getByRole("alertdialog", { name: "Change format" });
    expect(dialog).toHaveTextContent("Switching to Yahoo Standard moves every player to the bench.");
    expect(onFormatChange).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Switch format" }));
    expect(onFormatChange).toHaveBeenCalledWith("yahoo-standard");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  test("Cancel keeps the current format", () => {
    const { onFormatChange } = renderPage();

    fireEvent.change(screen.getByLabelText("Format"), { target: { value: "sleeper-default" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onFormatChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Format")).toHaveValue("espn-standard");
  });
});

// ---------- Bench suggestions ----------

describe("bench suggestions", () => {
  test("suggests a lower-risk bench player who is allowed in a high-risk starter's slot", () => {
    // Williams starts at RB and is spiking; Luepke (FB) on the bench is normal and can play RB.
    renderPage({ roster: [WILLIAMS, LUEPKE], slotOf: { 8: "RB", 9: "BENCH" } });

    expect(screen.getByText("Consider starting Hunter Luepke over Javonte Williams.")).toBeInTheDocument();
  });

  test("makes no suggestion when the only bench player isn't allowed in that slot", () => {
    // Lamb (WR) can't play the RB slot Williams is in.
    renderPage({ roster: [WILLIAMS, LAMB], slotOf: { 8: "RB", 10: "BENCH" } });

    expect(screen.queryByText(/Consider starting/)).not.toBeInTheDocument();
  });

  test("makes no suggestion when the bench player wouldn't lower the risk", () => {
    const spiking = player(11, "Rico Dowdle", "RB", 90, 200); // 1.8, also high, and further from 1.0
    renderPage({ roster: [WILLIAMS, spiking], slotOf: { 8: "RB", 11: "BENCH" } });

    expect(screen.queryByText(/Consider starting/)).not.toBeInTheDocument();
  });

  test("makes no suggestion when no starter is high risk", () => {
    renderPage({ roster: [LUEPKE, WILLIAMS], slotOf: { 9: "RB", 8: "BENCH" } });

    expect(screen.queryByText(/Consider starting/)).not.toBeInTheDocument();
  });
});

// ---------- Availability (DEV-115) ----------

test("an injured player on the roster shows his tag instead of his ACWR; a questionable one keeps it", () => {
  const out = { ...WILLIAMS, availability: "OUT", injury: "Ankle" };
  const questionable = { ...PRESCOTT, availability: "QUESTIONABLE", injury: "Knee" };
  renderPage({ roster: [questionable, out] });

  expect(screen.getByText("Out · Ankle")).toBeInTheDocument();
  expect(screen.queryByText(/ACWR 1\.60/)).not.toBeInTheDocument();
  expect(screen.getByText(/ACWR 1\.00/)).toBeInTheDocument();
  expect(screen.getByLabelText("Questionable: Knee")).toBeInTheDocument();
});

test("the lineup suggests moving an injured starter to a free IR spot, and Apply makes the moves", () => {
  const out = { ...WILLIAMS, availability: "OUT", injury: "Ankle" };
  const onApplySuggestion = vi.fn();
  renderPage({ roster: [out, LUEPKE], slotOf: { [LUEPKE.id]: "BENCH" }, onApplySuggestion });

  const suggestions = within(screen.getByRole("list", { name: "Lineup suggestions" }));
  expect(suggestions.getByText(
    "Move Javonte Williams to IR (he is out (ankle)) and start Hunter Luepke.",
  )).toBeInTheDocument();
  fireEvent.click(suggestions.getByRole("button", { name: "Apply" }));

  expect(onApplySuggestion).toHaveBeenCalledWith([
    { playerId: WILLIAMS.id, spotId: "IR" },
    { playerId: LUEPKE.id, spotId: "RB1" },
  ]);
});

test("with no IR spot free, the lineup suggests benching an injured starter", () => {
  const out = { ...WILLIAMS, availability: "OUT", injury: "Ankle" };
  renderPage({ formatId: "sleeper-default", roster: [out, LUEPKE], slotOf: { [LUEPKE.id]: "BENCH" } });

  expect(within(screen.getByRole("list", { name: "Lineup suggestions" })).getByText(
    "Bench Javonte Williams (Out · Ankle) and start Hunter Luepke.",
  )).toBeInTheDocument();
});

// ---------- Opening a player (DEV-121) ----------

describe("opening a player from My Roster", () => {
  test("clicking a rostered player opens his page", () => {
    const onPlayerClick = vi.fn();
    renderPage({ onPlayerClick });

    fireEvent.click(screen.getByText("Dak Prescott"));

    expect(onPlayerClick).toHaveBeenCalledWith(PRESCOTT);
  });

  test("clicking elsewhere on his item opens it too", () => {
    const onPlayerClick = vi.fn();
    renderPage({ onPlayerClick, notes: { 7: "Monitor snaps" } });

    fireEvent.click(screen.getByText("Monitor snaps"));

    expect(onPlayerClick).toHaveBeenCalledWith(PRESCOTT);
  });

  test("his name can be reached with Tab and opened with Enter", async () => {
    const user = (await import("@testing-library/user-event")).default.setup();
    const onPlayerClick = vi.fn();
    renderPage({ onPlayerClick });

    await user.tab();
    while (document.activeElement !== screen.getByRole("button", { name: "Dak Prescott" })) {
      await user.tab();
    }
    await user.keyboard("{Enter}");

    expect(onPlayerClick).toHaveBeenCalledTimes(1);
    expect(onPlayerClick).toHaveBeenCalledWith(PRESCOTT);
  });

  test("using the move, edit or remove controls doesn't open the page", () => {
    const onPlayerClick = vi.fn();
    const { onMove, onRemove } = renderPage({ onPlayerClick });

    moveTo("Dak Prescott", "BN");
    fireEvent.click(screen.getByLabelText("Move Dak Prescott"));
    fireEvent.click(screen.getByText("Remove"));
    fireEvent.click(screen.getByText("Add note"));
    fireEvent.click(screen.getByLabelText("Note"));
    fireEvent.click(screen.getByText("Cancel"));

    expect(onMove).toHaveBeenCalled();
    expect(onRemove).toHaveBeenCalled();
    expect(onPlayerClick).not.toHaveBeenCalled();
  });
});
