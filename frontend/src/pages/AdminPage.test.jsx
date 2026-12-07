import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import AdminPage from "./AdminPage";

const ROSTERS = [
  { profileId: "11111111-aaaa-bbbb-cccc-000000000001", lastActiveAt: "2026-08-01T12:00:00Z", rosterSize: 7, formatId: "yahoo-standard" },
  { profileId: "22222222-aaaa-bbbb-cccc-000000000002", lastActiveAt: "2026-09-15T12:00:00Z", rosterSize: 2, formatId: "espn-standard" },
];
const FORMATS = [{ id: "yahoo-standard", label: "Yahoo Standard" }, { id: "espn-standard", label: "ESPN Standard" }];

function renderPage({ load = vi.fn().mockResolvedValue(ROSTERS), remove = vi.fn() } = {}) {
  render(<AdminPage formats={FORMATS} load={load} remove={remove} />);
  return { load, remove };
}

const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);

describe("AdminPage", () => {
  test("lists rosters inactive for over 60 days by default, with last active, size and format", async () => {
    const { load } = renderPage();

    expect(await screen.findByRole("table", { name: "2 inactive rosters" })).toBeInTheDocument();
    expect(load).toHaveBeenCalledWith(60);
    expect(rows()[0]).toHaveTextContent("11111111…Aug 1, 20267Yahoo Standard");
    expect(rows()[1]).toHaveTextContent("22222222…Sep 15, 20262ESPN Standard");
  });

  test("a different threshold reloads the list", async () => {
    const user = userEvent.setup();
    const { load } = renderPage();
    await screen.findByRole("table");

    await user.clear(screen.getByLabelText("Inactive for more than"));
    await user.type(screen.getByLabelText("Inactive for more than"), "90");
    await user.click(screen.getByRole("button", { name: "Show" }));

    expect(load).toHaveBeenLastCalledWith(90);
  });

  test("deleting asks first; cancelling deletes nothing", async () => {
    const user = userEvent.setup();
    const { remove } = renderPage();
    await screen.findByRole("table");

    await user.click(screen.getByRole("button", { name: `Delete the roster of user ${ROSTERS[0].profileId}` }));
    expect(within(rows()[0]).getByText("Delete 7 players? This can't be undone.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(remove).not.toHaveBeenCalled();
    expect(rows()).toHaveLength(2);
  });

  test("confirming deletes the roster, removes its row and says so", async () => {
    const user = userEvent.setup();
    const remove = vi.fn().mockResolvedValue({ profileId: ROSTERS[0].profileId, entriesDeleted: 7 });
    renderPage({ remove });
    await screen.findByRole("table");

    await user.click(screen.getByRole("button", { name: `Delete the roster of user ${ROSTERS[0].profileId}` }));
    await user.click(within(screen.getByRole("group", { name: "Confirm delete" })).getByRole("button", { name: "Delete" }));

    expect(remove).toHaveBeenCalledWith(ROSTERS[0].profileId, 60);
    expect(await screen.findByRole("status")).toHaveTextContent("Deleted the roster of user 11111111… (7 players).");
    expect(rows()).toHaveLength(1);
  });

  test("a refused delete shows the backend's reason and keeps the row", async () => {
    const user = userEvent.setup();
    const remove = vi.fn().mockRejectedValue(new Error("User 1111 has been active in the last 60 days"));
    renderPage({ remove });
    await screen.findByRole("table");

    await user.click(screen.getByRole("button", { name: `Delete the roster of user ${ROSTERS[0].profileId}` }));
    await user.click(within(screen.getByRole("group", { name: "Confirm delete" })).getByRole("button", { name: "Delete" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("has been active in the last 60 days");
    expect(rows()).toHaveLength(2);
  });

  test("says so when no roster is inactive", async () => {
    renderPage({ load: vi.fn().mockResolvedValue([]) });

    expect(await screen.findByText("No rosters inactive for more than 60 days.")).toBeInTheDocument();
  });
});
