import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button, Card, EmptyState, NavContext, PageLayout, StatGroup, StatTile, Table, Tag } from ".";

// Each component's look comes from tokens only (styles/tokens.test.js checks that, and the
// contrast of every token pair in light and dark), so these check structure and variants.

describe("Card", () => {
  it("is a padded surface by default, as the element asked for", () => {
    render(<Card as="section" aria-label="Stats">Content</Card>);

    const card = screen.getByRole("region", { name: "Stats" });
    expect(card).toHaveClass("card", "card-padded");
    expect(card).toHaveTextContent("Content");
  });

  it.each(["low", "medium", "high", "unknown", "injured", "accent", "caution"])("takes the %s tone", (tone) => {
    render(<Card data-testid="card" tone={tone} padded={false} />);

    expect(screen.getByTestId("card")).toHaveClass(`card-${tone}`);
    expect(screen.getByTestId("card")).not.toHaveClass("card-padded");
  });
});

describe("StatTile", () => {
  it("pairs a label with its value in a description list, the value toned by risk", () => {
    render(
      <StatGroup>
        <StatTile label="Last game" value={66} />
        <StatTile label="ACWR" value="1.62" tone="high" size="lg" />
      </StatGroup>,
    );

    const terms = screen.getAllByRole("term").map((t) => t.textContent);
    const values = screen.getAllByRole("definition");
    expect(terms).toEqual(["Last game", "ACWR"]);
    expect(values.map((v) => v.textContent)).toEqual(["66", "1.62"]);
    expect(values[1]).toHaveClass("tone-high");
  });
});

describe("Tag", () => {
  it.each(["neutral", "accent", "low", "medium", "high", "injured", "caution"])("comes in the %s tone", (tone) => {
    render(<Tag tone={tone}>KC</Tag>);

    expect(screen.getByText("KC")).toHaveClass("tag", `tag-${tone}`);
  });

  it("can be set in the code font, for codes", () => {
    render(<Tag mono>QB</Tag>);

    expect(screen.getByText("QB")).toHaveClass("tag-mono", "tag-neutral");
  });
});

describe("Button", () => {
  it.each(["secondary", "primary", "ghost", "danger"])("comes in the %s variant", (variant) => {
    const onClick = vi.fn();
    render(<Button variant={variant} onClick={onClick}>Go</Button>);

    fireEvent.click(screen.getByRole("button", { name: "Go" }));
    expect(screen.getByRole("button", { name: "Go" })).toHaveClass("btn", `btn-${variant}`);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("is a secondary, medium, type=button button unless told otherwise", () => {
    render(<Button size="sm">Small</Button>);

    const button = screen.getByRole("button", { name: "Small" });
    expect(button).toHaveClass("btn-secondary", "btn-sm");
    expect(button).toHaveAttribute("type", "button");
  });
});

describe("Table", () => {
  it("wraps the table in its own scroll box, so a wide table doesn't widen the page", () => {
    const { container } = render(
      <Table caption="Injuries">
        <thead><tr><th scope="col">Week</th></tr></thead>
        <tbody><tr><td>9</td></tr></tbody>
      </Table>,
    );

    expect(container.firstChild).toHaveClass("table-scroll");
    expect(screen.getByRole("table", { name: "Injuries" })).toHaveClass("table");
    expect(screen.getByRole("cell", { name: "9" })).toBeInTheDocument();
  });
});

describe("EmptyState", () => {
  it("shows its title, detail and action", () => {
    render(<EmptyState title="Nothing yet." action={<Button>Add one</Button>}>Add a player to start.</EmptyState>);

    expect(screen.getByText("Nothing yet.")).toHaveClass("empty-state-title");
    expect(screen.getByText("Add a player to start.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add one" })).toBeInTheDocument();
  });
});

describe("PageLayout", () => {
  it("lays out the title area and content at the chosen width, with a back link and actions", () => {
    const onBack = vi.fn();
    const { container } = render(
      <PageLayout title="Deshaun Watson" subtitle="CLE · QB" width="narrow"
        back={{ label: "Back to search", onClick: onBack }} actions={<Button>Compare</Button>}>
        <p>Body</p>
      </PageLayout>,
    );

    expect(container.firstChild).toHaveClass("page", "page-narrow");
    expect(screen.getByRole("heading", { level: 1, name: "Deshaun Watson" })).toBeInTheDocument();
    expect(screen.getByText("CLE · QB")).toHaveClass("page-subtitle");
    expect(within(container.querySelector(".page-title-row")).getByRole("button", { name: "Compare" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back to search" }));
    expect(onBack).toHaveBeenCalled();
    expect(screen.getByText("Body").closest(".page-content")).not.toBeNull();
  });

  it("shows the app's navigation menu when App provides its items", () => {
    const onClick = vi.fn();
    render(
      <NavContext.Provider value={[{ label: "Search", onClick }]}>
        <PageLayout title="Rosters" />
      </NavContext.Provider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Toggle navigation menu" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Search" }));
    expect(onClick).toHaveBeenCalled();
  });

  it("has no menu outside the app, e.g. in a test of one page", () => {
    render(<PageLayout title="Rosters" />);

    expect(screen.queryByRole("button", { name: "Toggle navigation menu" })).not.toBeInTheDocument();
  });
});
