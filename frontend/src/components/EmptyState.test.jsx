import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import Button from "./Button";
import EmptyState from "./EmptyState";

describe("EmptyState", () => {
  it("shows its message", () => {
    render(<EmptyState>No players found</EmptyState>);

    expect(screen.getByText("No players found")).toHaveClass("empty-state-message");
  });

  it("can have a title above the message", () => {
    render(<EmptyState title="Your roster is empty">Add players from any card.</EmptyState>);

    expect(screen.getByText("Your roster is empty")).toHaveClass("empty-state-title");
    expect(screen.getByText("Add players from any card.")).toBeInTheDocument();
  });

  it("can offer an action", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <EmptyState action={<Button onClick={onClick}>Search players</Button>}>
        Nothing here yet.
      </EmptyState>,
    );

    await user.click(screen.getByRole("button", { name: "Search players" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("leaves out the parts it isn't given and keeps extra attributes", () => {
    const { container } = render(<EmptyState title="Only a title" className="extra" role="status" />);

    const box = screen.getByRole("status");
    expect(box).toHaveClass("empty-state", "extra");
    expect(container.querySelector(".empty-state-message")).toBeNull();
    expect(container.querySelector(".empty-state-action")).toBeNull();
  });
});
