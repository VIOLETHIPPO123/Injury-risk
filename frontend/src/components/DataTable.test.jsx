import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DataTable from "./DataTable";

function renderTable(props = {}) {
  render(
    <DataTable aria-label="Injuries" {...props}>
      <thead>
        <tr>
          <th scope="col">Season</th>
          <th scope="col">Body part</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>2025</td>
          <td>Hamstring</td>
        </tr>
      </tbody>
    </DataTable>,
  );
  return screen.getByRole("table", { name: "Injuries" });
}

describe("DataTable", () => {
  it("renders an accessible table with its headers and rows", () => {
    const table = renderTable();

    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Season",
      "Body part",
    ]);
    expect(within(table).getByRole("cell", { name: "Hamstring" })).toBeInTheDocument();
  });

  it("sits in a wrapper that scrolls sideways on narrow screens", () => {
    const table = renderTable();

    expect(table).toHaveClass("data-table");
    expect(table.parentElement).toHaveClass("data-table-scroll");
  });

  it("keeps extra classes", () => {
    const table = renderTable({ className: "injury-history-table" });

    expect(table).toHaveClass("data-table", "injury-history-table");
  });
});
