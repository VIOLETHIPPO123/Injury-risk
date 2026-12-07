import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, test, vi } from "vitest";
import App from "./App";
import { getPlayers } from "./services/playerService";
import { API_ROSTER_FORMATS } from "./utils/rosterFormats.fixture";

vi.mock("./services/playerService", () => ({
  getPlayers: vi.fn(),
}));

const PLAYERS = [
  {
    id: 7,
    name: "Jacoby Brissett",
    team: "ARI",
    position: "QB",
    snapsLastGame: 68,
    snapsLast4Games: 253,
    depthRank: 1,
  },
];

function jsonResponse(status, body) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
}

// The token the fake backend turns away, as if Supabase had revoked or expired it.
const REVOKED_TOKEN = "revoked-token";
// What the fake POST /auth/signin accepts.
const PASSWORD = "correct-password";

// What the roster endpoint (GET /roster on the backend) returns when the app loads. Tests that start with entries overwrite it.
let savedEntries = [];
// The league's format, as GET /roster/settings returns it. PUT /roster/settings changes it.
let savedFormatId = "espn-standard";

// A token that won't expire during the tests, stored the way a real sign-in stores it.
function storeSignedInSession() {
  localStorage.setItem(
    "sidelined.session",
    JSON.stringify({ accessToken: "test-token", expiresAt: Math.floor(Date.now() / 1000) + 3600 }),
  );
}

// A fake backend for the roster CRUD endpoints. Players come from the mocked playerService above.
// Every test starts signed in, since the roster is the signed-in user's; the sign-in tests below
// clear the session first.
beforeEach(() => {
  localStorage.clear();
  storeSignedInSession();
  savedEntries = [];
  savedFormatId = "espn-standard";
  vi.stubGlobal(
    "fetch",
    vi.fn((url, options = {}) => {
      const method = options.method ?? "GET";
      const auth = options.headers?.Authorization;

      if (url.endsWith("/auth/signin")) {
        const { password } = JSON.parse(options.body);
        return password === PASSWORD
          ? jsonResponse(200, { access_token: "fresh-token", expires_in: 3600 })
          : jsonResponse(400, { error_code: "invalid_credentials", msg: "Invalid login credentials" });
      }
      // Like the real backend: the roster (except the format list) and /me need a valid token.
      const needsToken = url.endsWith("/me") || (url.includes("/roster") && !url.endsWith("/roster/formats"));
      if (needsToken && (!auth || auth === `Bearer ${REVOKED_TOKEN}`)) {
        return jsonResponse(401, {});
      }
      const id = Number(url.match(/\/roster\/(\d+)$/)?.[1]);
      const movedId = Number(url.match(/\/roster\/(\d+)\/slot$/)?.[1]);

      if (url.endsWith("/roster") && method === "POST") {
        const { playerId, note } = JSON.parse(options.body);
        return jsonResponse(201, { id: 1, playerId, slot: "BENCH", note });
      }
      if (url.endsWith("/roster")) return jsonResponse(200, savedEntries);
      if (movedId && method === "PUT") {
        const { slot } = JSON.parse(options.body);
        savedEntries = savedEntries.map((e) => (e.id === movedId ? { ...e, slot } : e));
        return jsonResponse(200, savedEntries.find((e) => e.id === movedId));
      }
      if (id && method === "PUT") {
        const existing = savedEntries.find((e) => e.id === id);
        return jsonResponse(200, { ...existing, ...JSON.parse(options.body) });
      }
      if (id && method === "DELETE") return jsonResponse(204);
      if (url.endsWith("/roster/formats")) return jsonResponse(200, API_ROSTER_FORMATS);
      if (url.endsWith("/roster/settings") && method === "PUT") {
        savedFormatId = JSON.parse(options.body).formatId;
        return jsonResponse(200, { formatId: savedFormatId });
      }
      if (url.endsWith("/roster/settings")) return jsonResponse(200, { formatId: savedFormatId });
      if (url.endsWith("/me")) return jsonResponse(200, { role: "USER" });
      if (url.endsWith("/injuries")) return jsonResponse(200, []);
      if (url.endsWith("/workload")) return jsonResponse(200, []);
      if (url.endsWith("/injuries/latest-report")) return jsonResponse(200, { season: 2026, week: 13 });
      if (url.endsWith("/data-freshness")) {
        return jsonResponse(200, { snapsSeason: 2026, snapsWeek: 12, injurySeason: 2026, injuryWeek: 13 });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    }),
  );
});

function rosterGetCalls() {
  return fetch.mock.calls.filter(
    ([url, opts]) => url.endsWith("/roster") && opts?.method === "GET",
  );
}

// Picks a slot for a player on My Roster, then presses Move.
function moveTo(playerName, slotId) {
  const select = screen.getByRole("combobox", { name: `Move ${playerName}` });
  fireEvent.change(select, { target: { value: slotId } });
  fireEvent.click(within(select.closest(".my-roster-move")).getByRole("button", { name: "Move" }));
}

// The homepage has no menu; its feature cards lead to each section.
function featureCard(label) {
  return screen.getByRole("button", { name: new RegExp(`^${label}`) });
}

const homeTitle = () => screen.getByRole("button", { name: "SIDELINED, go to home page" });
const menuToggle = () => screen.getByRole("button", { name: "Toggle navigation menu" });

async function openMyRosterPage() {
  fireEvent.click(featureCard("My Roster"));
}

// Types a query into the search box and presses Enter to fill the results grid.
function submitSearch(text) {
  const searchBox = screen.getByRole("combobox", { name: "Search players by name" });
  fireEvent.change(searchBox, { target: { value: text } });
  fireEvent.keyDown(searchBox, { key: "Enter" });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

async function renderHome(players = []) {
  getPlayers.mockResolvedValue(players);
  render(<App />);
  await screen.findByTestId("home-backdrop");
}

describe("homepage animation", () => {
  it("renders the workload pulse on load", async () => {
    await renderHome();

    expect(screen.getByTestId("workload-pulse")).toBeInTheDocument();
  });

  it("animates the title in, while keeping its name readable as one word", async () => {
    await renderHome();

    expect(screen.getByRole("heading", { level: 1 })).toContainElement(homeTitle());
    expect(screen.getAllByTestId("staggered-text")).toHaveLength(2);
  });

  it("holds the bars back for the title on first load, but not after returning home", async () => {
    const user = userEvent.setup();
    await renderHome();
    const firstBarDelay = () =>
      screen
        .getByTestId("workload-pulse")
        .querySelector(".workload-pulse-bar").style.animationDelay;
    expect(firstBarDelay()).toBe("1300ms");

    await user.click(featureCard("About"));
    await user.click(homeTitle());

    expect(firstBarDelay()).toBe("0ms");
  });

  it("fills the homepage with the backdrop and feature cards showing live counts", async () => {
    savedEntries = [{ id: 1, playerId: 7, note: "" }];
    await renderHome(PLAYERS);

    expect(screen.getByTestId("home-backdrop")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Teams/ })).toHaveTextContent(
      "Browse all 1 teams",
    );
    expect(screen.getByRole("button", { name: /Search/ })).toHaveTextContent(
      "Find any of 1 players",
    );
    expect(
      await screen.findByRole("button", { name: /On your roster: 1 \/ 16/ }),
    ).toBeInTheDocument();
  });

  it("opens a page from its feature card on the first click", async () => {
    const user = userEvent.setup();
    await renderHome();

    await user.click(screen.getByRole("button", { name: /My Roster/ }));

    expect(screen.getByRole("heading", { name: "My Roster" })).toBeInTheDocument();
    expect(screen.queryByTestId("home-backdrop")).not.toBeInTheDocument();
  });

  it("has an About card that opens the About page", async () => {
    const user = userEvent.setup();
    await renderHome();

    await user.click(screen.getByRole("button", { name: /About/ }));

    expect(
      screen.getByRole("heading", { name: "About Sidelined" }),
    ).toBeInTheDocument();
  });
});

describe("the title links home", () => {
  it("returns to the home page when clicked from a sub-page", async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.click(featureCard("Search"));

    await user.click(homeTitle());

    expect(screen.getByTestId("home-backdrop")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Search Players" })).not.toBeInTheDocument();
  });

  it("returns to the home page when reached with Tab and Enter is pressed", async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.click(featureCard("About"));

    // The skip link comes first, then the title.
    document.activeElement.blur();
    await user.tab();
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveFocus();
    await user.tab();
    expect(homeTitle()).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(screen.getByTestId("home-backdrop")).toBeInTheDocument();
  });

  it("does nothing on the home page, and the title animation doesn't replay", async () => {
    const user = userEvent.setup();
    await renderHome();
    const letters = screen.getAllByTestId("staggered-text")[0];
    expect(homeTitle()).toHaveAttribute("aria-current", "page");

    await user.click(homeTitle());

    expect(screen.getByTestId("home-backdrop")).toBeInTheDocument();
    // Same DOM node: the letters weren't remounted, so their animation didn't restart.
    expect(screen.getAllByTestId("staggered-text")[0]).toBe(letters);
  });

  it("doesn't replay the title animation when going out and back home", async () => {
    const user = userEvent.setup();
    await renderHome();
    const letters = screen.getAllByTestId("staggered-text")[0];

    await user.click(featureCard("Teams"));
    expect(homeTitle()).not.toHaveAttribute("aria-current");
    await user.click(homeTitle());

    expect(screen.getAllByTestId("staggered-text")[0]).toBe(letters);
  });
});

describe("navigation menu", () => {
  it("isn't on the home page", async () => {
    await renderHome();

    expect(
      screen.queryByRole("button", { name: "Toggle navigation menu" }),
    ).not.toBeInTheDocument();
  });

  it("is on a sub-page and opens on the first click", async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.click(featureCard("Search"));

    await user.click(menuToggle());

    expect(screen.getByRole("button", { name: "Teams" })).toBeInTheDocument();
  });

  it("is part of the one page layout every sub-page uses", async () => {
    const user = userEvent.setup();
    await renderHome();
    const layout = () => document.querySelector("#content > section.page");

    for (const label of ["Teams", "Search", "My Roster", "About"]) {
      await user.click(homeTitle());
      await user.click(featureCard(label));
      expect(layout()).toContainElement(menuToggle());
      expect(screen.getAllByRole("button", { name: "Toggle navigation menu" })).toHaveLength(1);
    }
    await user.click(screen.getByRole("button", { name: /what is acwr/i }));
    expect(layout()).toContainElement(menuToggle());
  });

  it.each([
    ["Teams", "Teams"],
    ["Search", "Search Players"],
    ["My Roster", "My Roster"],
    ["About", "About Sidelined"],
  ])(
    "has a %s item that navigates to the %s page",
    async (label, pageHeading) => {
      const user = userEvent.setup();
      await renderHome();
      // Start on a different page, so the item really has to navigate.
      await user.click(featureCard(label === "About" ? "Search" : "About"));

      await user.click(menuToggle());
      await user.click(screen.getByRole("button", { name: label }));

      expect(
        screen.getByRole("heading", { name: pageHeading }),
      ).toBeInTheDocument();
    },
  );

  it("isn't shown inside the search embedded in the compare panel", async () => {
    const user = userEvent.setup();
    await renderHome(PLAYERS);
    await user.click(featureCard("Search"));
    await user.type(screen.getByRole("combobox", { name: "Search players by name" }), "bri");
    await user.keyboard("{ArrowDown}{Enter}");

    await user.click(screen.getByRole("button", { name: "Compare" }));

    const panel = screen.getByRole("dialog", { name: "Compare with my roster" });
    expect(within(panel).getByRole("heading", { name: "Search Players" })).toBeInTheDocument();
    expect(
      within(panel).queryByRole("button", { name: "Toggle navigation menu" }),
    ).not.toBeInTheDocument();
    expect(within(panel).queryByRole("button", { name: /back to/i })).not.toBeInTheDocument();
  });
});

describe("back links", () => {
  it.each([
    ["Teams", "Teams"],
    ["Search", "Search Players"],
    ["My Roster", "My Roster"],
    ["About", "About Sidelined"],
  ])("the %s page has no Back to home link", async (label, pageHeading) => {
    const user = userEvent.setup();
    await renderHome();

    await user.click(featureCard(label));

    expect(screen.getByRole("heading", { name: pageHeading })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /back to home/i })).not.toBeInTheDocument();
  });

  it("the ACWR page links back to About", async () => {
    const user = userEvent.setup();
    await renderHome();
    await user.click(featureCard("About"));
    await user.click(screen.getByRole("button", { name: /what is acwr/i }));

    await user.click(screen.getByRole("button", { name: "Back to About" }));

    expect(screen.getByRole("heading", { name: "About Sidelined" })).toBeInTheDocument();
  });
});

describe("homepage navigation", () => {

  it("does not show the What is ACWR? link on the homepage", async () => {
    await renderHome();

    expect(
      screen.queryByRole("button", { name: /what is acwr/i }),
    ).not.toBeInTheDocument();
  });

  it("reaches the ACWR info page from a link on the About page", async () => {
    const user = userEvent.setup();
    await renderHome();

    await user.click(featureCard("About"));
    await user.click(screen.getByRole("button", { name: /what is acwr/i }));

    expect(
      screen.getByRole("heading", { name: "Understanding ACWR" }),
    ).toBeInTheDocument();
  });
});

test("Add to roster submits the expected payload and the player shows up on My Roster", async () => {
  // Arrange
  await renderHome(PLAYERS);
  fireEvent.click(featureCard("Search"));
  submitSearch("brissett");

  // Act
  fireEvent.click(screen.getByText("Add to roster"));

  // Assert — the request sent to the backend
  const postCall = fetch.mock.calls.find(([, opts]) => opts?.method === "POST");
  expect(postCall[0]).toBe("http://localhost:8080/roster");
  // apiFetch adds the signed-in user's token.
  expect(postCall[1].headers).toEqual({
    "Content-Type": "application/json",
    Authorization: "Bearer test-token",
  });
  expect(JSON.parse(postCall[1].body)).toEqual({ playerId: 7, note: "" });

  // Assert — the UI reflects the new entry
  expect(await screen.findByText("On my roster")).toBeInTheDocument();
  expect(screen.queryByText("Add to roster")).not.toBeInTheDocument();
  fireEvent.click(homeTitle());
  await openMyRosterPage();
  expect(screen.getByText("Jacoby Brissett")).toBeInTheDocument();
  // The new entry came from the POST response; the list was never reloaded.
  expect(rosterGetCalls()).toHaveLength(1);
});

describe("roster updates without a page refresh", () => {
  test("editing a note shows the new note right away", async () => {
    // Arrange
    savedEntries = [{ id: 1, playerId: 7, note: "Monitor snaps" }];
    await renderHome(PLAYERS);
    await openMyRosterPage();
    expect(await screen.findByText("Monitor snaps")).toBeInTheDocument();

    // Act
    fireEvent.click(screen.getByText("Edit note"));
    fireEvent.change(screen.getByLabelText("Note"), {
      target: { value: "Snap share dropping" },
    });
    fireEvent.click(screen.getByText("Save"));

    // Assert — wait for the form to close, since the open textarea also contains the draft text.
    expect(await screen.findByText("Edit note")).toBeInTheDocument();
    expect(screen.getByText("Snap share dropping")).toBeInTheDocument();
    expect(screen.queryByText("Monitor snaps")).not.toBeInTheDocument();
    expect(rosterGetCalls()).toHaveLength(1);
  });

  test("removing an entry takes it off the list right away", async () => {
    // Arrange
    savedEntries = [{ id: 1, playerId: 7, note: "Monitor snaps" }];
    await renderHome(PLAYERS);
    await openMyRosterPage();
    expect(await screen.findByText("Jacoby Brissett")).toBeInTheDocument();

    // Act
    fireEvent.click(screen.getByText("Remove"));

    // Assert
    expect(await screen.findByText(/Your roster is empty/)).toBeInTheDocument();
    expect(screen.queryByText("Jacoby Brissett")).not.toBeInTheDocument();
    expect(rosterGetCalls()).toHaveLength(1);
  });

  test("removing an entry brings back Add to roster for that player", async () => {
    // Arrange
    savedEntries = [{ id: 1, playerId: 7, note: "" }];
    await renderHome(PLAYERS);
    await openMyRosterPage();
    fireEvent.click(await screen.findByText("Remove"));
    await screen.findByText(/Your roster is empty/);

    // Act
    fireEvent.click(menuToggle());
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    submitSearch("brissett");

    // Assert
    expect(screen.getByText("Add to roster")).toBeEnabled();
  });
});

describe("the DEV-112 redesign", () => {
  test("Remove can be undone: the player comes back with the same note and slot", async () => {
    savedEntries = [{ id: 1, playerId: 7, slot: "QB", note: "Watch his snaps" }];
    const user = userEvent.setup();
    await renderHome(PLAYERS);
    await openMyRosterPage();

    await user.click(await screen.findByRole("button", { name: "Remove Jacoby Brissett" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Removed Jacoby Brissett.");
    await user.click(screen.getByRole("button", { name: "Undo" }));

    const post = await waitFor(() => {
      const call = fetch.mock.calls.find(([url, o]) => url.endsWith("/roster") && o?.method === "POST");
      expect(call).toBeDefined();
      return call;
    });
    expect(JSON.parse(post[1].body)).toEqual({ playerId: 7, note: "Watch his snaps" });
    await waitFor(() =>
      expect(fetch.mock.calls.some(([url, o]) => url.endsWith("/roster/1/slot") && o?.method === "PUT")).toBe(true));
    expect(await screen.findByText("Watch his snaps")).toBeInTheDocument();
  });

  test("sub-pages say how current the data is; the home page doesn't", async () => {
    await renderHome(PLAYERS);
    expect(screen.queryByText(/Snaps through week/)).not.toBeInTheDocument();

    fireEvent.click(featureCard("Search"));

    expect(await screen.findByText("Snaps through week 12 · Week 13 injury report")).toBeInTheDocument();
  });

  test("a new page takes focus on its title and names the browser tab", async () => {
    const user = userEvent.setup();
    await renderHome(PLAYERS);

    await user.click(featureCard("Search"));

    expect(screen.getByRole("heading", { level: 1, name: "Search Players" })).toHaveFocus();
    expect(document.title).toBe("Search Players · Sidelined");
  });

  test("on sub-pages the site title isn't a second h1; the page's own title is", async () => {
    await renderHome(PLAYERS);
    fireEvent.click(featureCard("About"));

    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual(["About Sidelined"]);
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute("href", "#content");
  });

  test("players that couldn't load can be tried again", async () => {
    getPlayers.mockRejectedValueOnce(new Error("Failed to fetch"));
    getPlayers.mockResolvedValueOnce(PLAYERS);
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText("Couldn't load the players.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByTestId("home-backdrop")).toBeInTheDocument();
  });

  test("a team defense can be added to the roster, for the DEF slot", async () => {
    const defense = { id: 50, name: "Arizona Cardinals D/ST", team: "ARI", position: "DEF", snapsLastGame: 0, snapsLast4Games: 0 };
    await renderHome([...PLAYERS, defense]);
    fireEvent.click(featureCard("Search"));
    submitSearch("cardinals");

    fireEvent.click(screen.getByText("Add to roster"));

    await waitFor(() =>
      expect(fetch.mock.calls.some(([url, o]) => url.endsWith("/roster") && o?.method === "POST")).toBe(true));
  });
});

test("a player can be added to the roster from his own page", async () => {
  const user = userEvent.setup();
  await renderHome(PLAYERS);
  fireEvent.click(featureCard("Search"));
  submitSearch("brissett");
  await user.click(screen.getByRole("heading", { level: 2, name: "Jacoby Brissett" }));

  await user.click(screen.getByRole("button", { name: "Add to roster" }));

  expect(await screen.findByText("✓ On my roster")).toBeInTheDocument();
  const post = fetch.mock.calls.find(([url, o]) => url.endsWith("/roster") && o?.method === "POST");
  expect(JSON.parse(post[1].body)).toEqual({ playerId: 7, note: "" });
});

describe("search persistence", () => {
  const SEARCH_PLAYERS = [
    { id: 1, name: "CeeDee Lamb", team: "DAL", position: "WR", snapsLastGame: 60, snapsLast4Games: 230 },
    { id: 2, name: "Dak Prescott", team: "DAL", position: "QB", snapsLastGame: 68, snapsLast4Games: 253 },
    { id: 3, name: "A.J. Brown", team: "PHI", position: "WR", snapsLastGame: 58, snapsLast4Games: 220 },
  ];

  async function openSearchPage(user) {
    await user.click(featureCard("Search"));
  }

  function chip(group, label) {
    return within(screen.getByRole("group", { name: group })).getByRole("button", { name: label });
  }

  it("keeps the query and filters after leaving search and coming back", async () => {
    const user = userEvent.setup();
    await renderHome(SEARCH_PLAYERS);

    await openSearchPage(user);
    await user.type(screen.getByRole("combobox", { name: "Search players by name" }), "la");
    await user.click(chip("Position", "WR"));
    await user.click(chip("Team", "DAL"));
    await user.click(homeTitle());
    await openSearchPage(user);

    expect(screen.getByRole("combobox", { name: "Search players by name" })).toHaveValue("la");
    expect(chip("Position", "WR")).toHaveAttribute("aria-pressed", "true");
    expect(chip("Team", "DAL")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("CeeDee Lamb")).toBeInTheDocument();
    expect(screen.queryByText("A.J. Brown")).not.toBeInTheDocument();
  });

  it("keeps the risk sort and its direction after leaving search and coming back", async () => {
    const user = userEvent.setup();
    await renderHome(SEARCH_PLAYERS);

    await openSearchPage(user);
    await user.click(screen.getByRole("button", { name: "Sort by risk" }));
    await user.click(screen.getByRole("button", { name: "Lowest risk first" }));
    await user.click(homeTitle());
    await openSearchPage(user);

    expect(screen.getByRole("button", { name: "Sort by risk" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Lowest risk first" })).toHaveAttribute("aria-pressed", "true");
    // ACWR: Brown 1.05, Lamb 1.04 and Prescott 1.08 are all low; lowest first = closest to 1.0.
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "CeeDee Lamb",
      "A.J. Brown",
      "Dak Prescott",
    ]);
  });

  it("starts empty again after Reset, even after leaving and coming back", async () => {
    const user = userEvent.setup();
    await renderHome(SEARCH_PLAYERS);

    await openSearchPage(user);
    await user.click(chip("Team", "PHI"));
    await user.click(screen.getByRole("button", { name: "Sort by risk" }));
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    await user.click(homeTitle());
    await openSearchPage(user);

    expect(chip("Team", "PHI")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Sort by risk" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0);
    expect(screen.getByText("Type a player's name, or pick a position or team.")).toBeInTheDocument();
  });
});

describe("opening a player and going back", () => {
  // From the homepage's feature cards, or the menu on any other page.
  async function openMenuItem(user, label) {
    if (screen.queryByTestId("home-backdrop")) {
      await user.click(featureCard(label));
    } else {
      await user.click(menuToggle());
      await user.click(screen.getByRole("button", { name: label }));
    }
  }

  it("returns to search, with the query kept, when the player was opened from search", async () => {
    const user = userEvent.setup();
    await renderHome(PLAYERS);

    await openMenuItem(user, "Search");
    await user.type(screen.getByRole("combobox", { name: "Search players by name" }), "bri");
    await user.keyboard("{ArrowDown}{Enter}");
    expect(screen.getByRole("heading", { level: 1, name: "Jacoby Brissett" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Back to search" }));

    expect(screen.getByRole("heading", { name: "Search Players" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Search players by name" })).toHaveValue("bri");
  });

  it("returns to the team roster when the player was opened from the formation", async () => {
    const user = userEvent.setup();
    await renderHome(PLAYERS);

    await openMenuItem(user, "Teams");
    await user.click(screen.getByRole("button", { name: "ARI" }));
    await user.click(screen.getByRole("heading", { name: "Jacoby Brissett" }));
    expect(screen.getByRole("heading", { level: 1, name: "Jacoby Brissett" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Back to team" }));

    expect(screen.getByRole("heading", { level: 1, name: "Arizona Cardinals" })).toBeInTheDocument();
  });

  it("returns to My Roster when the player was opened from it", async () => {
    savedEntries = [{ id: 1, playerId: 7, slot: "QB", note: "" }];
    const user = userEvent.setup();
    await renderHome(PLAYERS);

    await openMyRosterPage();
    await user.click(await screen.findByRole("button", { name: "Jacoby Brissett" }));
    expect(screen.getByRole("heading", { level: 1, name: "Jacoby Brissett" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Back to My Roster" }));

    expect(screen.getByRole("heading", { level: 1, name: "My Roster" })).toBeInTheDocument();
  });

  it("uses the latest origin after opening players from both places", async () => {
    const user = userEvent.setup();
    await renderHome(PLAYERS);

    await openMenuItem(user, "Teams");
    await user.click(screen.getByRole("button", { name: "ARI" }));
    await user.click(screen.getByRole("heading", { name: "Jacoby Brissett" }));
    await user.click(screen.getByRole("button", { name: "Back to team" }));
    await user.click(screen.getByRole("button", { name: "Back to teams" }));
    await user.click(homeTitle());

    await openMenuItem(user, "Search");
    await user.type(screen.getByRole("combobox", { name: "Search players by name" }), "jacoby{Enter}");
    await user.click(screen.getByRole("heading", { level: 2, name: "Jacoby Brissett" }));
    await user.click(screen.getByRole("button", { name: "Back to search" }));

    expect(screen.getByRole("heading", { name: "Search Players" })).toBeInTheDocument();
  });
});

describe("roster limits and errors", () => {
  async function searchForBrissett() {
    fireEvent.click(featureCard("Search"));
    submitSearch("brissett");
  }

  test("with 16 players rostered, Add to roster is disabled and reads Roster full (16)", async () => {
    // Arrange — a full Standard roster of other players.
    savedEntries = Array.from({ length: 16 }, (_, i) => ({ id: i + 1, playerId: 100 + i, note: "" }));
    await renderHome(PLAYERS);
    await screen.findByRole("button", { name: /On your roster: 16 \/ 16/ });

    // Act
    await searchForBrissett();

    // Assert
    expect(screen.getByRole("button", { name: "Roster full (16)" })).toBeDisabled();
  });

  test("a failed add shows the backend's error in the error banner", async () => {
    // Arrange
    await renderHome(PLAYERS);
    fetch.mockImplementationOnce(() =>
      Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) }),
    );
    await searchForBrissett();

    // Act
    fireEvent.click(screen.getByText("Add to roster"));

    // Assert
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't update your roster. Please try again.",
    );
    expect(screen.getByText("Add to roster")).toBeEnabled();
  });
});

describe("the lineup on My Roster", () => {
  const rb = (id, name) => ({ id, name, team: "DAL", position: "RB", snapsLastGame: 50, snapsLast4Games: 200 });
  // Added in this order; the backend has them in RB, RB, FLEX and on the bench.
  const RBS = [rb(1, "Back One"), rb(2, "Back Two"), rb(3, "Back Three"), rb(4, "Back Four")];

  async function openLineup() {
    const slots = ["RB", "RB", "FLEX", "BENCH"];
    savedEntries = RBS.map((p, i) => ({ id: p.id, playerId: p.id, slot: slots[i], note: "" }));
    await renderHome(RBS);
    await openMyRosterPage();
    await screen.findByText("Back Four");
  }

  const listText = (name) => screen.getByRole("list", { name }).textContent;

  test("benching a starter leaves their slot open instead of promoting another bench player", async () => {
    await openLineup();

    moveTo("Back One", "BN");

    await waitFor(() => expect(listText("Bench")).toContain("Back One"));
    expect(savedEntries.find((e) => e.id === 1).slot).toBe("BENCH");
    const starters = within(screen.getByRole("list", { name: "Starters" }));
    expect(starters.queryByText("Back One")).not.toBeInTheDocument();
    expect(starters.queryByText("Back Four")).not.toBeInTheDocument();
    expect(listText("Bench")).toContain("Back One");
    expect(listText("Bench")).toContain("Back Four");
  });

  test("moving a player into an occupied slot sends that slot's player to the bench", async () => {
    await openLineup();

    moveTo("Back Four", "RB1");

    await waitFor(() => expect(listText("Starters")).toContain("Back Four"));
    expect(listText("Bench")).toContain("Back One");
    expect(savedEntries.map((e) => e.slot)).toEqual(["BENCH", "RB", "FLEX", "RB"]);
  });

  test("a move the backend refuses shows why, and the player stays put", async () => {
    await openLineup();
    fetch.mockImplementationOnce(() =>
      Promise.resolve({
        ok: false,
        status: 409,
        json: () => Promise.resolve({ error: "Only a player with an Active injury can go on IR: 4" }),
      }),
    );

    moveTo("Back Four", "IR");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't update your roster. Only a player with an Active injury can go on IR: 4",
    );
    expect(listText("Bench")).toContain("Back Four");
  });

  test("switching format after confirming saves it and moves every player to the bench", async () => {
    await openLineup();

    fireEvent.change(screen.getByLabelText("Format"), { target: { value: "sleeper-default" } });
    fireEvent.click(screen.getByRole("button", { name: "Switch format" }));

    await waitFor(() => expect(screen.getByLabelText("Format")).toHaveValue("sleeper-default"));
    expect(savedFormatId).toBe("sleeper-default");
    expect(within(screen.getByRole("list", { name: "Starters" })).getAllByText("Empty")).toHaveLength(10);
    for (const p of RBS) expect(listText("Bench")).toContain(p.name);
  });

  test("loads the league's saved format", async () => {
    savedFormatId = "yahoo-standard";
    await openLineup();

    expect(screen.getByLabelText("Format")).toHaveValue("yahoo-standard");
    expect(screen.getByText("4 / 15 players")).toBeInTheDocument();
  });

  test("a rejected format change shows the error and keeps the current format", async () => {
    await openLineup();
    fetch.mockImplementationOnce(() =>
      Promise.resolve({ ok: false, status: 400, json: () => Promise.resolve({}) }),
    );

    fireEvent.change(screen.getByLabelText("Format"), { target: { value: "sleeper-default" } });
    fireEvent.click(screen.getByRole("button", { name: "Switch format" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't update your roster. Please try again.",
    );
    expect(screen.getByLabelText("Format")).toHaveValue("espn-standard");
  });
});

describe("signing in and the My Roster guard", () => {
  async function signInWith(user, password = PASSWORD) {
    await user.type(screen.getByLabelText("Email"), "fan@example.com");
    await user.type(screen.getByLabelText("Password"), password);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
  }

  const signInHeading = () => screen.queryByRole("heading", { name: "Sign in" });

  test("signed out, My Roster shows sign-in, then My Roster itself once signed in", async () => {
    localStorage.clear();
    savedEntries = [{ id: 1, playerId: 7, slot: "BENCH", note: "" }];
    const user = userEvent.setup();
    await renderHome(PLAYERS);

    await user.click(featureCard("My Roster"));
    expect(signInHeading()).toBeInTheDocument();
    // Nothing was asked of the roster while signed out.
    expect(rosterGetCalls()).toHaveLength(0);

    await signInWith(user);

    expect(await screen.findByRole("heading", { name: "My Roster" })).toBeInTheDocument();
    expect(await screen.findByText("Jacoby Brissett")).toBeInTheDocument();
    const rosterCall = fetch.mock.calls.find(([url, opts]) => url.endsWith("/roster") && opts?.method === "GET");
    expect(rosterCall[1].headers.Authorization).toBe("Bearer fresh-token");
  });

  test("a wrong password stays on sign-in with Supabase's message", async () => {
    localStorage.clear();
    const user = userEvent.setup();
    await renderHome(PLAYERS);

    await user.click(featureCard("My Roster"));
    await signInWith(user, "wrong");

    expect(await screen.findByText("That email and password don't match. Try again, or create an account."))
      .toBeInTheDocument();
    expect(signInHeading()).toBeInTheDocument();
  });

  test("an expired stored token counts as signed out", async () => {
    localStorage.setItem(
      "sidelined.session",
      JSON.stringify({ accessToken: "old", expiresAt: Math.floor(Date.now() / 1000) - 60 }),
    );
    const user = userEvent.setup();
    await renderHome(PLAYERS);

    await user.click(featureCard("My Roster"));

    expect(signInHeading()).toBeInTheDocument();
    expect(screen.queryByText(/Couldn't update your roster/)).not.toBeInTheDocument();
  });

  test("a token the backend rejects sends the user to sign-in instead of showing an error, then back", async () => {
    localStorage.setItem(
      "sidelined.session",
      JSON.stringify({ accessToken: REVOKED_TOKEN, expiresAt: Math.floor(Date.now() / 1000) + 3600 }),
    );
    getPlayers.mockResolvedValue(PLAYERS);
    const user = userEvent.setup();
    render(<App />);

    // The roster load on start-up was turned away, so the app goes straight to sign-in.
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Your session has expired");
    expect(screen.queryByText(/Couldn't update your roster/)).not.toBeInTheDocument();
    expect(localStorage.getItem("sidelined.session")).toBeNull();

    // Signing in again goes back to where the user was: the homepage.
    await signInWith(user);
    expect(await screen.findByTestId("home-backdrop")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });

  test("a token rejected mid-use sends the user to sign-in, then back to that page", async () => {
    const user = userEvent.setup();
    await renderHome(PLAYERS);
    await user.click(featureCard("Search"));
    submitSearch("brissett");
    // The session ends while the user is on the search page.
    localStorage.setItem(
      "sidelined.session",
      JSON.stringify({ accessToken: REVOKED_TOKEN, expiresAt: Math.floor(Date.now() / 1000) + 3600 }),
    );

    await user.click(screen.getByRole("button", { name: "Add to roster" }));

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByText(/Couldn't update your roster/)).not.toBeInTheDocument();
    await signInWith(user);
    expect(await screen.findByRole("heading", { name: "Search Players" })).toBeInTheDocument();
  });

  test("signed out, Add to roster leads to sign-in and back to the same page", async () => {
    localStorage.clear();
    const user = userEvent.setup();
    await renderHome(PLAYERS);
    await user.click(featureCard("Search"));
    submitSearch("brissett");

    await user.click(screen.getByRole("button", { name: "Add to roster" }));
    expect(signInHeading()).toBeInTheDocument();
    await signInWith(user);

    expect(await screen.findByRole("heading", { name: "Search Players" })).toBeInTheDocument();
  });

  test("Sign out forgets the roster and guards My Roster again", async () => {
    savedEntries = [{ id: 1, playerId: 7, slot: "BENCH", note: "" }];
    const user = userEvent.setup();
    await renderHome(PLAYERS);
    await user.click(featureCard("My Roster"));
    expect(await screen.findByText("Jacoby Brissett")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Sign out" }));

    expect(localStorage.getItem("sidelined.session")).toBeNull();
    expect(screen.getByTestId("home-backdrop")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    await user.click(featureCard("My Roster"));
    expect(signInHeading()).toBeInTheDocument();
  });

  test("the role from /me is kept: an admin sees the Admin badge", async () => {
    const realFetch = fetch.getMockImplementation();
    fetch.mockImplementation((url, options) =>
      url.endsWith("/me") ? jsonResponse(200, { role: "ADMIN" }) : realFetch(url, options),
    );

    await renderHome(PLAYERS);

    expect(await screen.findByText("Admin")).toBeInTheDocument();
  });

  // ---------- Admin: Refresh player data and inactive rosters ----------

  // The fake backend, with /me answering `role` and the refresh endpoint answering `refresh()`.
  function backendWith(role, refresh) {
    const realFetch = fetch.getMockImplementation();
    fetch.mockImplementation((url, options) => {
      if (url.endsWith("/me")) return jsonResponse(200, { role });
      if (url.endsWith("/admin/players/refresh")) return refresh(options);
      if (url.includes("/admin/rosters/inactive")) return jsonResponse(200, []);
      return realFetch(url, options);
    });
  }

  const refreshCalls = () => fetch.mock.calls.filter(([url]) => url.endsWith("/admin/players/refresh"));

  // Signs in as the role, waits for /me, and opens the admin page from the menu.
  async function openAdminPage(user) {
    await renderHome(PLAYERS);
    await screen.findByText("Admin");
    await user.click(featureCard("About"));
    await user.click(menuToggle());
    await user.click(screen.getByRole("button", { name: "Admin" }));
  }

  async function refreshNow(user) {
    await user.click(screen.getByRole("button", { name: "Refresh player data" }));
    await user.click(screen.getByRole("button", { name: "Refresh now" }));
  }

  test("a non-admin sees no admin tools anywhere", async () => {
    backendWith("USER", () => jsonResponse(403, { error: "Admins only" }));
    const user = userEvent.setup();
    await renderHome(PLAYERS);

    // Sign out only appears once signed in, and /me has answered by the time the roster shows.
    expect(await screen.findByRole("button", { name: "Sign out" })).toBeInTheDocument();
    await waitFor(() => expect(fetch.mock.calls.some(([url]) => url.endsWith("/me"))).toBe(true));
    expect(screen.queryByRole("button", { name: "Refresh player data" })).not.toBeInTheDocument();
    expect(screen.queryByText("Admin")).not.toBeInTheDocument();

    await user.click(featureCard("About"));
    await user.click(menuToggle());
    expect(screen.getByRole("button", { name: "Search" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Admin" })).not.toBeInTheDocument();
  });

  test("a signed-out visitor never sees the admin tools", async () => {
    localStorage.clear();

    await renderHome(PLAYERS);

    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh player data" })).not.toBeInTheDocument();
  });

  test("an admin's menu has Admin, which opens the page with both tools; Refresh isn't by Sign out", async () => {
    backendWith("ADMIN", () => jsonResponse(200, {}));
    const user = userEvent.setup();

    await openAdminPage(user);

    expect(screen.getByRole("heading", { level: 1, name: "Admin" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Player data" })).toBeInTheDocument();
    expect(await screen.findByText("No rosters inactive for more than 60 days.")).toBeInTheDocument();
    expect(within(document.querySelector(".account-bar")).queryByRole("button", { name: /Refresh/ }))
      .not.toBeInTheDocument();
  });

  test("an admin's refresh asks first, then runs, reloads the players and says when and what changed", async () => {
    backendWith("ADMIN", () =>
      jsonResponse(200, {
        players: { added: 3, updated: 12, skipped: 1, defensesAdded: 0 },
        workloads: { added: 1400, updated: 2, unmatched: 60 },
        injuries: { added: 40, updated: 5, unmatched: 300 },
        availability: { updated: 25, injuredReserve: 240, out: 60, doubtful: 10, questionable: 90 },
      }),
    );
    const user = userEvent.setup();
    await openAdminPage(user);
    const playerLoadsBefore = getPlayers.mock.calls.length;

    await user.click(screen.getByRole("button", { name: "Refresh player data" }));
    expect(refreshCalls()).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Refresh now" }));

    const result = await screen.findByText(/^Refreshed at /);
    expect(result).toHaveTextContent("Data now covers: snaps through week 12 · week 13 injury report.");
    expect(screen.getByText("3 new and 12 updated players")).toBeInTheDocument();
    expect(screen.getByText("240 on IR, 60 out, 10 doubtful, 90 questionable")).toBeInTheDocument();
    expect(refreshCalls()).toHaveLength(1);
    expect(refreshCalls()[0][1]).toEqual({
      method: "POST",
      headers: { Authorization: "Bearer test-token" },
    });
    expect(getPlayers.mock.calls.length).toBe(playerLoadsBefore + 1);
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText(/^Refreshed at /)).not.toBeInTheDocument();
  });

  test("while a refresh runs it can't be started twice, and it says it's working", async () => {
    let finish;
    backendWith("ADMIN", () => new Promise((resolve) => { finish = resolve; }));
    const user = userEvent.setup();
    await openAdminPage(user);

    await refreshNow(user);

    expect(await screen.findByText(/Refreshing from nflverse…/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh player data" })).not.toBeInTheDocument();
    expect(refreshCalls()).toHaveLength(1);

    finish(await jsonResponse(200, {
      players: { added: 0, updated: 0, skipped: 0, defensesAdded: 0 },
      workloads: { added: 0, updated: 0, unmatched: 0 },
    }));
    expect(await screen.findByRole("button", { name: "Refresh player data" })).toBeEnabled();
  });

  test("a refresh the backend turns down says so plainly, with Try again", async () => {
    backendWith("ADMIN", () => jsonResponse(502, { error: "Couldn't download players" }));
    const user = userEvent.setup();
    await openAdminPage(user);

    await refreshNow(user);

    expect(await screen.findByText(
      "The refresh didn't finish: Couldn't download players. The data shown hasn't changed.",
    )).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  });

  test("the Sign in button comes back to where the user was", async () => {
    localStorage.clear();
    const user = userEvent.setup();
    await renderHome(PLAYERS);
    await user.click(featureCard("About"));

    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await signInWith(user);

    expect(await screen.findByRole("heading", { name: "About Sidelined" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });
});

describe("coming back from Google sign-in", () => {
  test("a Google user is signed in, gets their role from /me and lands where they were headed", async () => {
    // main.jsx has already stored the token from the URL; App gets the result.
    savedEntries = [{ id: 1, playerId: 7, slot: "BENCH", note: "" }];
    getPlayers.mockResolvedValue(PLAYERS);

    render(<App oauthResult={{ signedIn: true, returnTo: "my-roster" }} />);

    expect(await screen.findByRole("heading", { name: "My Roster" })).toBeInTheDocument();
    expect(await screen.findByText("Jacoby Brissett")).toBeInTheDocument();
    const meCall = fetch.mock.calls.find(([url]) => url.endsWith("/me"));
    expect(meCall[1].headers.Authorization).toBe("Bearer test-token");
  });

  test("with nowhere to go back to, a Google user lands on the homepage", async () => {
    getPlayers.mockResolvedValue(PLAYERS);

    render(<App oauthResult={{ signedIn: true, returnTo: null }} />);

    expect(await screen.findByTestId("home-backdrop")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });

  test("a failed Google sign-in shows sign-in with the reason", async () => {
    localStorage.clear();
    getPlayers.mockResolvedValue(PLAYERS);

    render(<App oauthResult={{ error: "User cancelled the login" }} />);

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Google sign-in didn't work: User cancelled the login");
    expect(screen.getByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
  });
});
