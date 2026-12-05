import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import Card from "./Card";

describe("Card", () => {
  it("is a plain, medium-padded div by default", () => {
    render(<Card data-testid="card">Content</Card>);

    const card = screen.getByTestId("card");
    expect(card.tagName).toBe("DIV");
    expect(card).toHaveClass("card", "card-pad-md");
    expect(card).not.toHaveClass("card-elevated", "card-interactive");
    expect(card).toHaveTextContent("Content");
  });

  it("can draw an accent stripe on the top or left edge", () => {
    const { rerender } = render(<Card data-testid="card" edge="top" />);
    expect(screen.getByTestId("card")).toHaveClass("card-edge-top");

    rerender(<Card data-testid="card" edge="left" />);
    expect(screen.getByTestId("card")).toHaveClass("card-edge-left");
  });

  it("renders as another element, such as a clickable button", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Card as="button" type="button" interactive elevated onClick={onClick}>
        Open roster
      </Card>,
    );

    const card = screen.getByRole("button", { name: "Open roster" });
    expect(card).toHaveClass("card-interactive", "card-elevated");
    await user.click(card);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("has a compact padding for list rows and keeps extra classes", () => {
    render(
      <ul>
        <Card as="li" padding="sm" className="my-row">
          Row
        </Card>
      </ul>,
    );

    const row = screen.getByRole("listitem");
    expect(row).toHaveClass("card-pad-sm", "my-row");
  });
});
