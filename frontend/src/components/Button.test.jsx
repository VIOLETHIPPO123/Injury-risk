import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import Button from "./Button";

describe("Button", () => {
  it("renders its label", () => {
    render(<Button>Roster</Button>);

    expect(screen.getByRole("button", { name: "Roster" })).toBeInTheDocument();
  });

  it("calls onClick when clicked", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Roster</Button>);

    await user.click(screen.getByRole("button", { name: "Roster" }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("does not call onClick before it is clicked", () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Roster</Button>);

    expect(onClick).not.toHaveBeenCalled();
  });

  it("is a soft, medium button unless told otherwise", () => {
    render(<Button>Roster</Button>);

    const button = screen.getByRole("button", { name: "Roster" });
    expect(button).toHaveClass("btn", "btn-soft", "btn-md");
    // A plain button, so it never submits a form by accident.
    expect(button).toHaveAttribute("type", "button");
  });

  it.each(["soft", "solid", "outline", "link"])("has a %s variant", (variant) => {
    render(<Button variant={variant}>Go</Button>);

    expect(screen.getByRole("button", { name: "Go" })).toHaveClass(`btn-${variant}`);
  });

  it("has a small size and keeps extra classes and attributes", () => {
    render(
      <Button size="sm" className="extra" type="submit" aria-label="Save note" disabled>
        Save
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Save note" });
    expect(button).toHaveClass("btn-sm", "extra");
    expect(button).toHaveAttribute("type", "submit");
    expect(button).toBeDisabled();
  });
});
