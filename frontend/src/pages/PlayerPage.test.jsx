import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import PlayerPage from "./PlayerPage";
import { getInjuries } from "../services/injuryService";
import { getWorkload } from "../services/workloadService";

// The player page loads injury and workload history itself; these tests answer with none
// unless they say otherwise.
vi.mock("../services/injuryService", () => ({
  getInjuries: vi.fn(() => Promise.resolve([])),
  getLatestInjuryReport: vi.fn(() => Promise.resolve({ season: 2026, week: 13 })),
}));
vi.mock("../services/workloadService", () => ({
  getWorkload: vi.fn(() => Promise.resolve([])),
}));

const LG = {
  id: 8,
  name: "Isaac Seumalo",
  team: "ARI",
  position: "LG",
  snapsLastGame: 40,
  snapsLast4Games: 262,
};

const RT = {
  id: 22,
  name: "Jawaan Taylor",
  team: "ATL",
  position: "RT",
  snapsLastGame: 57,
  snapsLast4Games: 272,
};

const QB = {
  id: 23,
  name: "Lamar Jackson",
  team: "BAL",
  position: "QB",
  snapsLastGame: 63,
  snapsLast4Games: 261,
};

async function openCompare(rosteredPlayers) {
  const user = userEvent.setup();
  render(
    <PlayerPage
      player={LG}
      rosteredPlayers={rosteredPlayers}
      onBack={vi.fn()}
    />,
  );
  await user.click(screen.getByRole("button", { name: "Compare" }));
  return screen.getByRole("dialog", { name: "Compare with my roster" });
}

describe("PlayerPage compare panel", () => {
  it("is closed until Compare is clicked", () => {
    render(<PlayerPage player={LG} rosteredPlayers={[RT]} onBack={vi.fn()} />);

    expect(
      screen.queryByRole("dialog", { name: "Compare with my roster" }),
    ).not.toBeInTheDocument();
  });

  it("opens without leaving the player page", async () => {
    await openCompare([RT]);

    expect(
      screen.getByRole("heading", { level: 1, name: "Isaac Seumalo" }),
    ).toBeInTheDocument();
  });

  it("lists a rostered RT on an LG's panel", async () => {
    const panel = await openCompare([RT]);

    expect(within(panel).getByText("Jawaan Taylor")).toBeInTheDocument();
  });

  it("leaves out rostered players from other position groups", async () => {
    const panel = await openCompare([RT, QB]);

    expect(within(panel).queryByText("Lamar Jackson")).not.toBeInTheDocument();
  });

  it("treats the list as empty when the only same-group player is the current one", async () => {
    const panel = await openCompare([LG, QB]);

    expect(within(panel).queryByRole("listitem")).not.toBeInTheDocument();
    expect(
      within(panel).getByText("No other OL players on your roster."),
    ).toBeInTheDocument();
  });

  describe("side-by-side view", () => {
    // ACWR: LG 40/65.5 = 0.61 (Ramping up), RT 57/68 = 0.84 (Normal), C 66/65 = 1.02 (Normal).
    const C = {
      id: 30,
      name: "Creed Humphrey",
      team: "KC",
      position: "C",
      snapsLastGame: 66,
      snapsLast4Games: 260,
    };

    async function compareWith(name, rosteredPlayers = [RT, C]) {
      const user = userEvent.setup();
      const panel = await openCompare(rosteredPlayers);
      await user.click(
        within(panel).getByRole("button", { name: `Compare with ${name}` }),
      );
      return {
        user,
        panel,
        view: within(panel).getByRole("region", {
          name: "Side-by-side comparison",
        }),
      };
    }

    function cell(view, rowLabel, playerName) {
      const columns = within(view).getAllByRole("columnheader");
      const column = columns.findIndex((th) => th.textContent.startsWith(playerName));
      const row = within(view).getByRole("rowheader", { name: rowLabel })
        .parentElement;
      return within(row).getAllByRole("cell")[column];
    }

    it("shows all four stats for both players", async () => {
      const { view } = await compareWith("Jawaan Taylor");

      for (const label of [
        "ACWR",
        "Risk tier",
        "Snaps last game",
        "4-game avg snaps",
      ]) {
        expect(
          within(view).getByRole("rowheader", { name: label }),
        ).toBeInTheDocument();
      }
      expect(cell(view, "ACWR", "Isaac Seumalo")).toHaveTextContent("0.61");
      expect(cell(view, "ACWR", "Jawaan Taylor")).toHaveTextContent("0.84");
      expect(cell(view, "Snaps last game", "Jawaan Taylor")).toHaveTextContent(
        "57",
      );
      expect(cell(view, "4-game avg snaps", "Isaac Seumalo")).toHaveTextContent(
        "66",
      );
    });

    it("highlights the riskier ACWR and tier, never the snap counts", async () => {
      const { view } = await compareWith("Jawaan Taylor");

      // The LG is further from 1.0 and in a higher tier; the RT played more snaps, which isn't risk.
      expect(cell(view, "ACWR", "Isaac Seumalo")).toHaveClass("riskier");
      expect(cell(view, "Risk tier", "Isaac Seumalo")).toHaveClass("riskier");
      expect(cell(view, "Snaps last game", "Jawaan Taylor")).not.toHaveClass("riskier");
      expect(cell(view, "4-game avg snaps", "Jawaan Taylor")).not.toHaveClass("riskier");
      expect(cell(view, "ACWR", "Jawaan Taylor")).not.toHaveClass("riskier");
    });

    it("names the safer player in the verdict", async () => {
      const { view } = await compareWith("Jawaan Taylor");

      expect(
        within(view).getByText("Safer start: Jawaan Taylor."),
      ).toBeInTheDocument();
    });

    it("swaps to a different comparison player", async () => {
      const { user, panel } = await compareWith("Jawaan Taylor");

      await user.click(
        within(panel).getByRole("button", { name: "Compare with Creed Humphrey" }),
      );

      const view = within(panel).getByRole("region", {
        name: "Side-by-side comparison",
      });
      expect(
        within(view).getByRole("columnheader", { name: "Creed Humphrey" }),
      ).toBeInTheDocument();
      expect(
        within(view).queryByRole("columnheader", { name: "Jawaan Taylor" }),
      ).not.toBeInTheDocument();
    });

    it("clears the comparison", async () => {
      const { user, panel, view } = await compareWith("Jawaan Taylor");

      await user.click(
        within(view).getByRole("button", { name: "Compare someone else" }),
      );

      expect(
        within(panel).queryByRole("region", { name: "Side-by-side comparison" }),
      ).not.toBeInTheDocument();
      expect(within(panel).getByText("Jawaan Taylor")).toBeInTheDocument();
    });
  });

  it("closes when Close is clicked", async () => {
    const user = userEvent.setup();
    const panel = await openCompare([RT]);

    await user.click(within(panel).getByRole("button", { name: "Close" }));

    expect(
      screen.queryByRole("dialog", { name: "Compare with my roster" }),
    ).not.toBeInTheDocument();
  });
});

describe("PlayerPage compare panel with no roster candidates", () => {
  const C = {
    id: 30,
    name: "Creed Humphrey",
    team: "KC",
    position: "C",
    snapsLastGame: 66,
    snapsLast4Games: 260,
  };
  const ALL_PLAYERS = [LG, RT, C, QB];

  async function openEmptyPanel() {
    const user = userEvent.setup();
    render(
      <PlayerPage
        player={LG}
        players={ALL_PLAYERS}
        rosteredPlayers={[QB]}
        onBack={vi.fn()}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Compare" }));
    const panel = screen.getByRole("dialog", {
      name: "Compare with my roster",
    });
    return { user, panel };
  }

  function resultNames(panel) {
    return within(panel)
      .queryAllByRole("heading", { level: 2 })
      .map((h) => h.textContent)
      .filter((text) => !text.startsWith("Compare"));
  }

  it("shows a search locked to the player's position group, without the player", async () => {
    const { user, panel } = await openEmptyPanel();
    const searchBox = within(panel).getByRole("combobox", {
      name: "Search players by name",
    });

    // Like the search page, it starts blank until there's a query.
    expect(resultNames(panel)).toEqual([]);
    expect(within(panel).getByText("Type a player's name, or pick a team.")).toBeInTheDocument();

    // "ja" also starts Lamar Jackson, but he's a QB, not OL.
    await user.type(searchBox, "ja{Enter}");
    expect(resultNames(panel)).toEqual(["Jawaan Taylor"]);

    // "is" starts Isaac Seumalo, the player being compared.
    await user.clear(searchBox);
    await user.type(searchBox, "is{Enter}");
    expect(resultNames(panel)).toEqual([]);
  });

  it("selects a search result for the side-by-side comparison", async () => {
    const { user, panel } = await openEmptyPanel();

    await user.type(
      within(panel).getByRole("combobox", { name: "Search players by name" }),
      "creed{Enter}",
    );
    await user.click(within(panel).getByRole("heading", { name: "Creed Humphrey" }));

    const view = within(panel).getByRole("region", {
      name: "Side-by-side comparison",
    });
    expect(
      within(view).getByRole("columnheader", { name: "Creed Humphrey" }),
    ).toBeInTheDocument();
    expect(within(view).getByText(/^Safer start:/)).toBeInTheDocument();
  });

  it("doesn't show the search when there are roster candidates", async () => {
    const user = userEvent.setup();
    render(
      <PlayerPage
        player={LG}
        players={ALL_PLAYERS}
        rosteredPlayers={[RT]}
        onBack={vi.fn()}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Compare" }));

    expect(
      screen.queryByRole("combobox", { name: "Search players by name" }),
    ).not.toBeInTheDocument();
  });
});

describe("PlayerPage compare panel with roster slots", () => {
  const wr = (id, name, slot) => ({
    id, name, team: "DAL", position: "WR", snapsLastGame: 60, snapsLast4Games: 240, slot,
  });
  const LAMB = wr(40, "CeeDee Lamb", { id: "WR1", label: "WR" });
  const PICKENS = wr(41, "George Pickens", { id: "FLEX", label: "FLEX" });
  const TOLBERT = wr(42, "Jalen Tolbert", { id: "BN", label: "Bench" });
  const COOKS = wr(43, "Brandin Cooks", { id: "WR2", label: "WR" });

  it("lists the rostered players in the group with their slots, never the current player", async () => {
    const user = userEvent.setup();
    render(
      <PlayerPage player={LAMB} rosteredPlayers={[LAMB, PICKENS, TOLBERT, COOKS, QB]} onBack={vi.fn()} />,
    );
    await user.click(screen.getByRole("button", { name: "Compare" }));
    const panel = screen.getByRole("dialog", { name: "Compare with my roster" });

    const items = within(panel).getAllByRole("listitem");
    expect(items.map((item) => item.querySelector(".compare-panel-name").textContent)).toEqual([
      "George Pickens",
      "Jalen Tolbert",
      "Brandin Cooks",
    ]);
    expect(within(items[0]).getByText("FLEX · DAL · WR")).toBeInTheDocument();
    expect(within(items[1]).getByText("Bench · DAL · WR")).toBeInTheDocument();
    // A WR in a WR slot doesn't repeat the position.
    expect(within(items[2]).getByText("WR · DAL")).toBeInTheDocument();
  });
});

describe("PlayerPage injury history", () => {
  it("loads the shown player's injuries and lists them", async () => {
    getInjuries.mockResolvedValueOnce([
      { season: 2025, week: 9, bodyPart: "Hamstring", type: "Strain", gamesMissed: 2, status: "Recovered" },
      { season: 2023, week: 5, bodyPart: "Hamstring", type: "Strain", gamesMissed: 1, status: "Recovered" },
    ]);

    render(<PlayerPage player={QB} onBack={vi.fn()} />);

    expect(getInjuries).toHaveBeenCalledWith(QB.id);
    expect(await screen.findByText("⚠ 2 hamstring injuries in 2 seasons.")).toBeInTheDocument();
  });

  it("shows No recorded injuries for a player without any", async () => {
    render(<PlayerPage player={QB} onBack={vi.fn()} />);

    expect(await screen.findByText("No recorded injuries.")).toBeInTheDocument();
  });
});

describe("PlayerPage ACWR trend", () => {
  it("loads the shown player's workload and charts it", async () => {
    // Weeks 1 to 5, steady 50 snaps: one ACWR value per week from week 4.
    getWorkload.mockResolvedValueOnce(
      [1, 2, 3, 4, 5].map((week) => ({ playerId: QB.id, week, snaps: 50 })),
    );

    render(<PlayerPage player={QB} onBack={vi.fn()} />);

    expect(getWorkload).toHaveBeenCalledWith(QB.id);
    expect(await screen.findByRole("img", { name: "Week 5: 50 snaps, ACWR 1.00" })).toBeInTheDocument();
  });

  it("shows No trend data yet for a player with no history", async () => {
    render(<PlayerPage player={QB} onBack={vi.fn()} />);

    expect(await screen.findByText("No trend data yet.")).toBeInTheDocument();
  });
});

describe("PlayerPage availability (DEV-114, DEV-115)", () => {
  it("shows an injured player's tag and no ACWR", () => {
    render(<PlayerPage player={{ ...LG, availability: "IR", injury: "Knee" }} onBack={() => {}} />);

    expect(screen.getByText("IR")).toBeInTheDocument();
    expect(screen.queryByText(/0\.61/)).not.toBeInTheDocument();
    expect(screen.getByText("Not expected to play, so no workload score.")).toBeInTheDocument();
  });

  it("gives a questionable player a Q badge beside his ACWR", () => {
    render(<PlayerPage player={{ ...LG, availability: "QUESTIONABLE", injury: "Knee" }} onBack={() => {}} />);

    expect(screen.getByLabelText("Questionable: Knee")).toBeInTheDocument();
  });

  it("says which week's injury report its data comes from", async () => {
    render(<PlayerPage player={LG} onBack={() => {}} />);

    expect(await screen.findByText("Injury data as of the week 13 report (2026 season).")).toBeInTheDocument();
  });
});

describe("the compare dialog (DEV-112 redesign)", () => {
  it("is a dialog that takes focus, closes on Escape and gives focus back to Compare", async () => {
    const user = userEvent.setup();
    render(<PlayerPage player={LG} players={[LG, RT]} rosteredPlayers={[RT]} onBack={vi.fn()} />);
    const compare = screen.getByRole("button", { name: "Compare" });

    await user.click(compare);
    const dialog = screen.getByRole("dialog", { name: "Compare with my roster" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(within(dialog).getByRole("heading", { name: /^Compare/ })).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await vi.waitFor(() => expect(compare).toHaveFocus());
  });

  it("marks the safer start's column, and the chosen player as selected, not disabled", async () => {
    const user = userEvent.setup();
    render(<PlayerPage player={LG} players={[LG, RT]} rosteredPlayers={[RT]} onBack={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Compare" }));

    await user.click(screen.getByRole("button", { name: "Compare with Jawaan Taylor" }));

    const chosen = screen.getByRole("button", { name: "Compare with Jawaan Taylor" });
    expect(chosen).toBeEnabled();
    expect(chosen).toHaveAttribute("aria-pressed", "true");
    // The RT (0.84) is nearer 1.0 than the LG (0.61): the safer start.
    expect(screen.getByRole("columnheader", { name: /Jawaan Taylor/ })).toHaveClass("safer");
  });
});

describe("an injured player's trend (DEV-112 redesign)", () => {
  it("is paused, with no Rising or Falling claimed", async () => {
    const games = [50, 50, 50, 50, 70, 80].map((snaps, i) => ({ playerId: 8, week: i + 1, snaps, type: "PLAYED" }));
    getWorkload.mockResolvedValueOnce(games);
    render(<PlayerPage player={{ ...LG, availability: "IR", injury: "Knee" }} onBack={() => {}} />);

    expect(await screen.findByText("IR: trend paused. The chart shows his workload before he was hurt.")).toBeInTheDocument();
    expect(screen.queryByText(/Last 3 weeks/)).not.toBeInTheDocument();
  });
});

describe("adding the player to the roster from his page", () => {
  const roster = (changes = {}) => ({ ids: new Set(), isFull: false, limit: 16, onAdd: vi.fn(), ...changes });

  it("offers Add to roster for a rosterable player", async () => {
    const user = userEvent.setup();
    const controls = roster();
    render(<PlayerPage player={QB} onBack={vi.fn()} roster={controls} />);

    await user.click(screen.getByRole("button", { name: "Add to roster" }));

    expect(controls.onAdd).toHaveBeenCalledWith(QB.id);
  });

  it("says when he's already on the roster, and when the roster is full", () => {
    const { rerender } = render(<PlayerPage player={QB} onBack={vi.fn()} roster={roster({ ids: new Set([QB.id]) })} />);
    expect(screen.getByText("✓ On my roster")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add to roster" })).not.toBeInTheDocument();

    rerender(<PlayerPage player={QB} onBack={vi.fn()} roster={roster({ isFull: true })} />);
    expect(screen.getByRole("button", { name: "Roster full (16)" })).toBeDisabled();
  });

  it("offers nothing for a position that can't be rostered", () => {
    render(<PlayerPage player={LG} onBack={vi.fn()} roster={roster()} />);

    expect(screen.queryByRole("button", { name: "Add to roster" })).not.toBeInTheDocument();
  });
});
