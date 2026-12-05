import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import PageLayout from "./PageLayout";
import { PageNavContext } from "./pageNav";

const NAV = [
  { label: "Roster", onClick: vi.fn() },
  { label: "Search", onClick: vi.fn() },
];
const menuToggle = () => screen.queryByRole("button", { name: "Toggle navigation menu" });

function renderWithNav(ui, items = NAV) {
  return render(<PageNavContext.Provider value={items}>{ui}</PageNavContext.Provider>);
}

describe("PageLayout", () => {
  it("gives the page its heading and content", () => {
    render(
      <PageLayout title="Rosters">
        <p>All 32 teams</p>
      </PageLayout>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Rosters" })).toBeInTheDocument();
    expect(screen.getByText("All 32 teams")).toBeInTheDocument();
  });

  it("puts the nav menu first, before the title", () => {
    const { container } = renderWithNav(<PageLayout title="Search Players" />);

    const layout = container.querySelector(".page-layout");
    expect(layout.firstElementChild).toContainElement(menuToggle());
  });

  it("has no menu when the app gives it no items (the home page)", () => {
    renderWithNav(<PageLayout title="Home" />, null);

    expect(menuToggle()).not.toBeInTheDocument();
  });

  it("doesn't add a second menu for a page shown inside another page", () => {
    renderWithNav(
      <PageLayout title="Player">
        <aside aria-label="Compare panel">
          <PageLayout title="Search Players" />
        </aside>
      </PageLayout>,
    );

    expect(screen.getAllByRole("button", { name: "Toggle navigation menu" })).toHaveLength(1);
    const panel = screen.getByRole("complementary", { name: "Compare panel" });
    expect(within(panel).queryByRole("button", { name: "Toggle navigation menu" })).toBeNull();
  });

  it("shows a back link above the title that calls its handler", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<PageLayout title="KC" back={{ label: "Back to teams", onClick }} />);

    const back = screen.getByRole("button", { name: "Back to teams" });
    expect(back.compareDocumentPosition(screen.getByRole("heading"))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    await user.click(back);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("shows `meta` under the title", () => {
    render(<PageLayout title="My Roster" meta={<p>3 / 15 players</p>} />);

    expect(screen.getByText("3 / 15 players").closest(".page-layout-meta")).toBeInTheDocument();
  });

  it.each(["xs", "sm", "md", "lg", "full"])("has a %s content width", (width) => {
    const { container } = render(<PageLayout width={width} className="about-page" />);

    expect(container.firstElementChild).toHaveClass(`page-layout-${width}`, "about-page");
  });

  it("leaves out the title area when there's nothing to put in it", () => {
    const { container } = render(<PageLayout>Loading…</PageLayout>);

    expect(container.querySelector(".page-layout-header")).toBeNull();
    expect(screen.getByText("Loading…")).toBeInTheDocument();
  });
});
