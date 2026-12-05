import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import Tag from "./Tag";

describe("Tag", () => {
  it("is a medium code tag by default", () => {
    render(<Tag>KC</Tag>);

    const tag = screen.getByText("KC");
    expect(tag.tagName).toBe("SPAN");
    expect(tag).toHaveClass("tag", "tag-code", "tag-md");
  });

  it.each(["code", "accent", "solid"])("has a %s variant", (variant) => {
    render(<Tag variant={variant}>Admin</Tag>);

    expect(screen.getByText("Admin")).toHaveClass(`tag-${variant}`);
  });

  it("has a small size and keeps extra classes and attributes", () => {
    render(
      <Tag size="sm" className="slot" title="Lineup slot">
        FLEX
      </Tag>,
    );

    const tag = screen.getByTitle("Lineup slot");
    expect(tag).toHaveClass("tag-sm", "slot");
    expect(tag).toHaveTextContent("FLEX");
  });
});
