import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import AdminPage from "./AdminPage";

const ROSTERS = [
  { profileId: "11111111-aaaa-bbbb-cccc-000000000001", lastActiveAt: "2026-08-01T12:00:00Z", rosterSize: 7, formatId: "yahoo-standard" },
  { profileId: "22222222-aaaa-bbbb-cccc-000000000002", lastActiveAt: "2026-09-15T12:00:00Z", rosterSize: 2, formatId: "espn-standard" },
];
const FORMATS = [{ id: "yahoo-standard", label: "Yahoo Standard" }, { id: "espn-standard", label: "ESPN Standard" }];

function renderPage({ load = vi.fn().mockResolvedValue(ROSTERS), remove = vi.fn(), ...props } = {}) {
  render(<AdminPage formats={FORMATS} load={load} remove={remove} {...props} />);
  return { load, remove };
}

const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const deleteButton = (n) => screen.getByRole("button", { name: new RegExp(`^Delete the roster of user ${n}`) });
const confirmGroup = () => screen.getByRole("group", { name: "Confirm delete" });

describe("inactive rosters", () => {
  test("lists rosters inactive for over 60 days by default, with last active, size and format", async () => {
    const { load } = renderPage();

    expect(await screen.findByRole("table", { name: "2 rosters inactive for more than 60 days" })).toBeInTheDocument();
    expect(load).toHaveBeenCalledWith(60);
    expect(rows()[0]).toHaveTextContent("11111111…Aug 1, 20267Yahoo Standard");
    expect(rows()[1]).toHaveTextContent("22222222…Sep 15, 20262ESPN Standard");
  });

  test("never shows a format's internal id", async () => {
    renderPage({ load: vi.fn().mockResolvedValue([{ ...ROSTERS[0], formatId: "old-format" }]) });

    expect(await screen.findByText("Unknown format")).toBeInTheDocument();
    expect(screen.queryByText("old-format")).not.toBeInTheDocument();
  });

  test("a different threshold reloads the list; an invalid one says why", async () => {
    const user = userEvent.setup();
    const { load } = renderPage();
    await screen.findByRole("table");
    const field = screen.getByLabelText("Inactive for more than");

    await user.clear(field);
    await user.type(field, "0");
    await user.click(screen.getByRole("button", { name: "Show" }));
    expect(screen.getByText("Enter a whole number of days, 1 or more.")).toBeInTheDocument();
    expect(field).toHaveAttribute("aria-invalid", "true");

    await user.clear(field);
    await user.type(field, "90");
    await user.click(screen.getByRole("button", { name: "Show" }));
    expect(load).toHaveBeenLastCalledWith(90);
    expect(screen.queryByText("Enter a whole number of days, 1 or more.")).not.toBeInTheDocument();
  });

  test("deleting asks first, naming the user, with focus on Cancel; cancelling deletes nothing", async () => {
    const user = userEvent.setup();
    const { remove } = renderPage();
    await screen.findByRole("table");

    await user.click(deleteButton("11111111"));
    expect(within(confirmGroup()).getByText(
      "Delete user 11111111…'s roster (7 players, last active Aug 1, 2026)? This can't be undone.",
    )).toBeInTheDocument();
    expect(within(confirmGroup()).getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(remove).not.toHaveBeenCalled();
    expect(rows()).toHaveLength(2);
  });

  test("confirming deletes the roster, removes its row and says so", async () => {
    const user = userEvent.setup();
    const remove = vi.fn().mockResolvedValue({ profileId: ROSTERS[0].profileId, entriesDeleted: 7 });
    renderPage({ remove });
    await screen.findByRole("table");

    await user.click(deleteButton("11111111"));
    await user.click(within(confirmGroup()).getByRole("button", { name: "Delete roster" }));

    expect(remove).toHaveBeenCalledWith(ROSTERS[0].profileId, 60);
    expect(await screen.findByText("Deleted the roster of user 11111111… (7 players).")).toBeInTheDocument();
    expect(rows()).toHaveLength(1);
  });

  test("a refused delete keeps the confirmation open with the backend's reason", async () => {
    const user = userEvent.setup();
    const remove = vi.fn().mockRejectedValue(new Error("User 1111 has been active in the last 60 days"));
    renderPage({ remove });
    await screen.findByRole("table");

    await user.click(deleteButton("11111111"));
    await user.click(within(confirmGroup()).getByRole("button", { name: "Delete roster" }));

    expect(await within(confirmGroup()).findByRole("alert")).toHaveTextContent("has been active in the last 60 days");
    expect(rows()).toHaveLength(2);
  });

  test("says so when no roster is inactive", async () => {
    renderPage({ load: vi.fn().mockResolvedValue([]) });

    expect(await screen.findByText("No rosters inactive for more than 60 days.")).toBeInTheDocument();
  });
});

describe("refreshing player data", () => {
  test("asks before running, since it takes a minute or two", async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn();
    renderPage({ onRefresh });

    await user.click(screen.getByRole("button", { name: "Refresh player data" }));
    expect(onRefresh).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Refresh now" }));

    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  test("while running, shows that it's working and how long it has been", () => {
    renderPage({ refreshing: true });

    expect(screen.getByText(/Refreshing from nflverse… 0s/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh player data" })).not.toBeInTheDocument();
  });

  test("a result shows its details and can be dismissed; a failure offers Try again", async () => {
    const user = userEvent.setup();
    const onDismissRefresh = vi.fn();
    const onRefresh = vi.fn();
    renderPage({
      refreshResult: { ok: false, text: "The refresh didn't finish: timed out. The data shown hasn't changed." },
      onRefresh,
      onDismissRefresh,
    });

    expect(screen.getByRole("alert")).toHaveTextContent("The refresh didn't finish: timed out.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onRefresh).toHaveBeenCalled();
    expect(onDismissRefresh).toHaveBeenCalled();
  });
});
