import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import PlayerCard from "./PlayerCard";

const PLAYER = {
  id: 7,
  name: "Jacoby Brissett",
  team: "ARI",
  position: "QB",
  snapsLastGame: 68,
  snapsLast4Games: 253,
};

test("renders the player's name, team and position", () => {
  // Arrange
  render(<PlayerCard {...PLAYER} />);

  // Assert
  expect(screen.getByText("Jacoby Brissett")).toBeInTheDocument();
  expect(screen.getByText("ARI")).toBeInTheDocument();
  expect(screen.getByText("QB")).toBeInTheDocument();
});

// What App passes in: nothing rostered, room left in a 16-player roster.
function roster(changes = {}) {
  return { ids: new Set(), isFull: false, limit: 16, onAdd: vi.fn(), ...changes };
}

test("clicking Add to roster passes the player id without opening the player", () => {
  // Arrange
  const controls = roster();
  const handleCardClick = vi.fn();
  render(<PlayerCard {...PLAYER} onClick={handleCardClick} roster={controls} />);

  // Act
  fireEvent.click(screen.getByRole("button", { name: "Add to roster" }));

  // Assert
  expect(controls.onAdd).toHaveBeenCalledTimes(1);
  expect(controls.onAdd).toHaveBeenCalledWith(7);
  expect(handleCardClick).not.toHaveBeenCalled();
});

test("a rostered player shows the On my roster badge instead of the button", () => {
  // Arrange
  render(<PlayerCard {...PLAYER} roster={roster({ ids: new Set([7]) })} />);

  // Assert
  expect(screen.getByText("On my roster")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Add to roster" })).not.toBeInTheDocument();
});

test("a player in an ineligible position has no add button", () => {
  // Arrange
  render(<PlayerCard {...PLAYER} position="LT" roster={roster()} />);

  // Assert
  expect(screen.queryByRole("button", { name: /roster/i })).not.toBeInTheDocument();
});

test("when the roster is full, the add button is disabled and names the limit", () => {
  // Arrange
  render(<PlayerCard {...PLAYER} roster={roster({ isFull: true })} />);

  // Assert
  expect(screen.getByRole("button", { name: "Roster full (16)" })).toBeDisabled();
});

test("no roster button or badge is shown without roster controls", () => {
  // Arrange
  render(<PlayerCard {...PLAYER} />);

  // Assert
  expect(screen.queryByText("Add to roster")).not.toBeInTheDocument();
  expect(screen.queryByText("On my roster")).not.toBeInTheDocument();
});

// ---------- Availability (DEV-115) ----------

const card = () => screen.getByRole("heading", { name: "Jacoby Brissett" }).closest("article");

test.each([
  ["IR", "Knee", "IR"],
  ["OUT", "Hamstring", "Out · Hamstring"],
  ["DOUBTFUL", "Ankle", "Doubtful · Ankle"],
])("a %s player shows the injured tag and no ACWR", (availability, injury, tag) => {
  render(<PlayerCard {...PLAYER} availability={availability} injury={injury} />);

  expect(screen.getByText(tag)).toBeInTheDocument();
  expect(screen.queryByText("1.08")).not.toBeInTheDocument();
  expect(screen.queryByText("Normal workload")).not.toBeInTheDocument();
  expect(card()).toHaveClass("injured");
});

test("a questionable player keeps his ACWR, with a Q badge", () => {
  render(<PlayerCard {...PLAYER} availability="QUESTIONABLE" injury="Knee" />);

  expect(screen.getByText(/1\.08/)).toBeInTheDocument();
  expect(screen.getByLabelText("Questionable: Knee")).toHaveTextContent("Q · Knee");
  expect(card()).not.toHaveClass("injured");
});

test.each([["AVAILABLE"], [undefined]])("an available player (%s) shows his ACWR and no tag or badge", (availability) => {
  render(<PlayerCard {...PLAYER} availability={availability} />);

  expect(screen.getByText("1.08")).toBeInTheDocument();
  expect(screen.queryByText("Q")).not.toBeInTheDocument();
  expect(document.querySelector(".injury-tag")).toBeNull();
});

// ---------- Structure (DEV-112 redesign) ----------

test("the player's name is the button that opens him, so Add to roster isn't nested in another button", async () => {
  const user = (await import("@testing-library/user-event")).default.setup();
  const onClick = vi.fn();
  render(<PlayerCard {...PLAYER} onClick={onClick} roster={roster()} />);

  const name = screen.getByRole("button", { name: "Jacoby Brissett" });
  expect(name.closest("h2")).not.toBeNull();
  expect(screen.getByRole("button", { name: "Add to roster" }).closest("h2")).toBeNull();
  name.focus();
  await user.keyboard("{Enter}");

  expect(onClick).toHaveBeenCalledTimes(1);
});

test("labels the snap counts, and shows the 4-game average as a whole number", () => {
  render(<PlayerCard {...PLAYER} />);

  expect(screen.getByText("Snaps last game").nextSibling).toHaveTextContent("68");
  expect(screen.getByText("4-game avg").nextSibling).toHaveTextContent("63");
  expect(screen.getByText("ACWR")).toBeInTheDocument();
});

test("a card without a button still has its footer row, so a row of cards lines up", () => {
  render(<PlayerCard {...PLAYER} />);

  expect(card().querySelector(".player-card-footer")).not.toBeNull();
});

test("a rostered player's card is ringed and marked Mine, and still says so in words", () => {
  render(<PlayerCard {...PLAYER} roster={roster({ ids: new Set([7]) })} />);

  expect(card()).toHaveClass("on-roster");
  expect(screen.getByText("✓ Mine")).toHaveAttribute("aria-hidden", "true");
  expect(screen.getByText("On my roster")).toBeInTheDocument();
});

test("a player who isn't rostered has no ring", () => {
  render(<PlayerCard {...PLAYER} roster={roster()} />);

  expect(card()).not.toHaveClass("on-roster");
  expect(screen.queryByText("✓ Mine")).not.toBeInTheDocument();
});
