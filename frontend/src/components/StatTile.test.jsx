import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import StatTile, { StatGroup } from "./StatTile";

function renderGroup(tiles) {
  render(<StatGroup aria-label="Snaps">{tiles}</StatGroup>);
  return screen.getByLabelText("Snaps");
}

describe("StatTile", () => {
  it("pairs each label with its value in a description list", () => {
    const group = renderGroup(
      <>
        <StatTile label="Last game" value={52} />
        <StatTile label="Last 4 games" value={180} />
      </>,
    );

    expect(group.tagName).toBe("DL");
    const terms = within(group).getAllByRole("term").map((t) => t.textContent);
    const values = within(group).getAllByRole("definition").map((d) => d.textContent);
    expect(terms).toEqual(["Last game", "Last 4 games"]);
    expect(values).toEqual(["52", "180"]);
  });

  it("is medium by default and has a small size for the player cards", () => {
    renderGroup(
      <>
        <StatTile label="Medium" value={1} />
        <StatTile label="Small" value={2} size="sm" />
      </>,
    );

    expect(screen.getByText("Medium").parentElement).toHaveClass("stat-tile-md");
    expect(screen.getByText("Small").parentElement).toHaveClass("stat-tile-sm");
  });

  it("shows a placeholder value as given", () => {
    renderGroup(<StatTile label="Last 4 games (avg)" value="—" />);

    expect(screen.getByRole("definition")).toHaveTextContent("—");
  });

  it("lets the group take extra classes", () => {
    render(<StatGroup className="snaps" data-testid="group" />);

    expect(screen.getByTestId("group")).toHaveClass("stat-group", "snaps");
  });
});
