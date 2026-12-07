import { useEffect, useRef, useState } from "react";
import { calculateAcwr, riskLevel } from "../utils/acwr";
import { isInjured, isQuestionable, questionableLabel, questionableTag } from "../utils/availability";
import { InjuryTag } from "../components/InjuryTag";
import { Button, Card, EmptyState, PageLayout, Tag } from "../components/ui";
import { benchSuggestions } from "../utils/lineupSuggestions";
import { BENCH, canMoveTo, DEFAULT_FORMAT, IR } from "../utils/rosterFormats";
import "./MyRosterPage.css";

// The controls inside a roster item. A click on one of them is that control's, not a click
// that opens the player.
const CONTROLS = "button, select, textarea, input, label, a, form";

// `moveOptions` lists every slot this player could be moved to, each with `disabled` set
// when their position isn't allowed there. A move happens only on the Move button, so
// arrowing through the slots (with the keyboard or a screen reader) moves no one. Clicking the
// item, anywhere but its controls, opens the player's page (`onOpen`); so does his name, a
// button reached with Tab.
function MyRosterItem({ entry, player, slot, moveOptions, onMove, onUpdate, onRemove, onOpen }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(entry.note ?? "");
  const [target, setTarget] = useState(slot.id);
  // A move made elsewhere (a suggestion, a swap) resets the picker to where he is now.
  const [shownSlot, setShownSlot] = useState(slot.id);
  if (shownSlot !== slot.id) {
    setShownSlot(slot.id);
    setTarget(slot.id);
  }

  const acwr = calculateAcwr(player.snapsLastGame, player.snapsLast4Games);
  const risk = riskLevel(acwr);

  function handleSave(e) {
    e.preventDefault();
    // onUpdate resolves to false when the save failed; stay in edit mode so the draft isn't lost.
    onUpdate(entry.id, draft).then((saved) => {
      if (saved) setEditing(false);
    });
  }

  function handleCancel() {
    setDraft(entry.note ?? "");
    setEditing(false);
  }

  return (
    // The name button is the keyboard way in; this click is a bigger target for the mouse.
    <Card
      tone={isInjured(player) ? "injured" : risk.tier}
      className={`my-roster-item${onOpen ? " openable" : ""}`}
      onClick={(e) => {
        if (onOpen && !e.target.closest(CONTROLS)) onOpen(player);
      }}
    >
      <div className="my-roster-item-header">
        <h3>
          {onOpen ? (
            <button type="button" className="my-roster-item-open" onClick={() => onOpen(player)}>
              {player.name}
            </button>
          ) : (
            player.name
          )}
        </h3>
        <div className="my-roster-item-tags">
          <Tag mono className="team">{player.team}</Tag>
          {/* A QB in the QB slot would repeat "QB"; the position only adds something
              for FLEX, Bench, IR, or e.g. an FB in an RB slot. */}
          {player.position !== slot.label && (
            <Tag mono className="position">{player.position}</Tag>
          )}
          {isInjured(player) ? (
            <InjuryTag player={player} className="my-roster-item-risk" />
          ) : (
            <span className="my-roster-item-risk">
              ACWR {acwr === null ? "—" : acwr.toFixed(2)} · {risk.label}
            </span>
          )}
          {isQuestionable(player) && (
            <Tag tone="caution" className="questionable-tag" aria-label={questionableLabel(player)}>
              {questionableTag(player)}
            </Tag>
          )}
        </div>
      </div>

      <div className="my-roster-move">
        <label htmlFor={`move-${entry.id}`}>Slot</label>
        <select
          id={`move-${entry.id}`}
          aria-label={`Move ${player.name}`}
          value={target}
          onChange={(e) => setTarget(e.target.value)}
        >
          {moveOptions.map((option) => (
            <option key={option.id} value={option.id} disabled={option.disabled}>
              {option.id === slot.id ? `${slot.label} (current)` : option.label}
            </option>
          ))}
        </select>
        <Button size="sm" disabled={target === slot.id} onClick={() => onMove(player.id, target)}>
          Move
        </Button>
      </div>

      {editing ? (
        <form className="my-roster-item-form" onSubmit={handleSave}>
          <label htmlFor={`note-${entry.id}`}>Note</label>
          <textarea
            id={`note-${entry.id}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={2}
          />
          <div className="my-roster-item-actions">
            <Button type="submit" variant="primary" size="sm">Save</Button>
            <Button variant="ghost" size="sm" onClick={handleCancel}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <>
          {entry.note && (
            <p className="my-roster-item-note">
              <span className="my-roster-item-note-label">Note:</span> {entry.note}
            </p>
          )}
          <div className="my-roster-item-actions">
            <Button size="sm" onClick={() => setEditing(true)}>
              {entry.note ? "Edit note" : "Add note"}
            </Button>
            <Button
              variant="danger"
              size="sm"
              aria-label={`Remove ${player.name}`}
              onClick={() => onRemove(entry.id)}
            >
              Remove
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}

// One row of the lineup: the slot's name, then its player, or "Empty" with a way to find one.
// `find` is { label, onClick } for an empty starting slot.
function LineupRow({ label, row, renderItem, find }) {
  return (
    <li className="lineup-slot">
      <Tag mono className="slot">{label}</Tag>
      {row ? (
        renderItem(row)
      ) : (
        <div className="lineup-open">
          <span>Empty</span>
          {find && (
            <Button variant="ghost" size="sm" onClick={find.onClick}>
              {find.label}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

// The empty bench or IR spots, as one row: "6 empty bench spots".
function EmptySpots({ count, label }) {
  if (count <= 0) return null;
  return (
    <li className="lineup-slot">
      <Tag mono className="slot">{label}</Tag>
      <p className="lineup-open lineup-open-many">
        {count} empty {label === "IR" ? "IR" : "bench"} {count === 1 ? "spot" : "spots"}
      </p>
    </li>
  );
}

// The lineup for the chosen format: starting slots, then bench and IR. `onPlayerClick(player)`
// opens a player's page; `onFindPlayers(positions)` opens search for an empty slot's positions;
// `onApplySuggestion(moves)` makes a suggestion's moves. `formats` are the
// lineup formats (from toLineupFormat) and `formatId` the chosen one's id. `slots` maps each
// player id to the slot they fill (from placeEntries); `limit` is the format's roster size,
// which players on IR don't count toward.
function MyRosterPage({
  entries,
  players,
  formats = [],
  formatId = DEFAULT_FORMAT,
  slots = new Map(),
  limit,
  onFormatChange,
  onMove,
  onUpdate,
  onRemove,
  onPlayerClick,
  onFindPlayers,
  onApplySuggestion,
}) {
  // The format the user picked, waiting for them to confirm the move to the bench.
  const [pendingFormat, setPendingFormat] = useState(null);
  const confirmRef = useRef(null);
  const formatSelect = useRef(null);

  // The confirmation takes focus when it opens, so keyboard users land on the choice.
  useEffect(() => {
    if (pendingFormat) confirmRef.current?.focus();
  }, [pendingFormat]);
  const format = formats.find((f) => f.id === formatId);

  // The formats come from the backend; there's no lineup to draw until they arrive.
  if (!format) {
    return (
      <PageLayout title="My Roster" width="medium" className="my-roster-page">
        <p>Loading roster formats…</p>
      </PageLayout>
    );
  }

  const rows = entries
    .map((entry) => ({
      entry,
      player: players.find((p) => p.id === entry.playerId),
      slot: slots.get(entry.playerId),
    }))
    .filter((row) => row.player && row.slot);
  const inSlot = (slot) => rows.filter((row) => row.slot === slot);
  const benchRows = inSlot(BENCH);
  const irRows = inSlot(IR);
  const suggestions = benchSuggestions(
    rows.map((row) => ({ ...row.player, slot: row.slot })),
    { irOpen: Math.max(0, format.ir - irRows.length) },
  );

  function moveOptions(row) {
    const irFull = irRows.length >= format.ir && row.slot !== IR;
    const starterOptions = format.starters.map((s) => {
      const occupant = rows.find((r) => r.slot === s);
      return {
        id: s.id,
        label: `${s.label} — ${occupant ? occupant.player.name : "empty"}`,
        disabled: !canMoveTo(format, s.id, row.player.position),
      };
    });
    const options = [
      ...starterOptions,
      { id: BENCH.id, label: BENCH.label, disabled: false },
      { id: IR.id, label: IR.label, disabled: !canMoveTo(format, IR.id, row.player.position, { irFull }) },
    ];
    // The slots they can move to first, then the greyed-out ones, each group in slot order.
    return [...options.filter((o) => !o.disabled), ...options.filter((o) => o.disabled)];
  }

  const renderItem = (row) => (
    <MyRosterItem
      key={row.entry.id}
      entry={row.entry}
      player={row.player}
      slot={row.slot}
      moveOptions={moveOptions(row)}
      onMove={onMove}
      onUpdate={onUpdate}
      onRemove={onRemove}
      onOpen={onPlayerClick}
    />
  );
  // Filled spots first, then one row for however many are left empty.
  const spots = (filled, count, label) => [
    ...filled.map((row) => <LineupRow key={row.entry.id} label={label} row={row} renderItem={renderItem} />),
    <EmptySpots key="empty" count={count - filled.length} label={label} />,
  ];
  // "Find a QB" for an empty starting slot; a slot taking several positions (FLEX) says "player".
  const findFor = (slot) =>
    onFindPlayers && {
      label: slot.allowed.length > 2 ? "Find a player" : `Find a ${slot.label}`,
      onClick: () => onFindPlayers(slot.allowed),
    };

  const count = entries.filter((e) => e.slot !== IR.slot).length;

  return (
    <PageLayout
      title="My Roster"
      subtitle={limit !== undefined && <span className="my-roster-count">{count} / {limit} players</span>}
      width="medium"
      className="my-roster-page"
    >
      <Card className="lineup-format">
        <label htmlFor="lineup-format">Format</label>
        <select
          ref={formatSelect}
          id="lineup-format"
          value={formatId}
          onChange={(e) => setPendingFormat(e.target.value)}
        >
          {formats.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </Card>

      {pendingFormat && (
        <Card tone="accent" className="lineup-confirm" role="alertdialog" aria-label="Change format">
          <p>
            Switching to {formats.find((f) => f.id === pendingFormat).label} moves every player to the
            bench.
          </p>
          <div className="my-roster-item-actions">
            <Button
              ref={confirmRef}
              variant="primary"
              size="sm"
              onClick={() => {
                onFormatChange(pendingFormat);
                setPendingFormat(null);
              }}
            >
              Switch format
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setPendingFormat(null);
                formatSelect.current?.focus();
              }}
            >
              Cancel
            </Button>
          </div>
        </Card>
      )}

      {suggestions.length > 0 && (
        <Card tone="caution" className="lineup-suggestions-card">
          <h2>Lineup suggestions</h2>
          <ul className="lineup-suggestions" aria-label="Lineup suggestions">
            {suggestions.map((s) => (
              <li key={s.starter.id}>
                <span>{s.text}</span>
                {onApplySuggestion && (
                  <Button size="sm" onClick={() => onApplySuggestion(s.moves)}>
                    Apply
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {entries.length === 0 && (
        <EmptyState title="Your roster is empty." className="my-roster-empty">
          Add QBs, RBs, WRs, TEs, kickers and team defenses with "Add to roster" on Teams or Search.
        </EmptyState>
      )}

      <section className="lineup-section" aria-labelledby="lineup-starters">
        <h2 id="lineup-starters">Starters</h2>
        <ul className="my-roster-list" aria-label="Starters">
          {format.starters.map((s) => (
            <LineupRow
              key={s.id}
              label={s.label}
              row={rows.find((r) => r.slot === s)}
              renderItem={renderItem}
              find={findFor(s)}
            />
          ))}
        </ul>
      </section>

      <section className="lineup-section" aria-labelledby="lineup-bench">
        <h2 id="lineup-bench">Bench</h2>
        <ul className="my-roster-list" aria-label="Bench">
          {spots(benchRows, format.bench, BENCH.label)}
        </ul>
      </section>

      <section className="lineup-section" aria-labelledby="lineup-ir">
        <h2 id="lineup-ir">IR</h2>
        <ul className="my-roster-list" aria-label="IR">
          {spots(irRows, format.ir, IR.label)}
        </ul>
      </section>
    </PageLayout>
  );
}

export default MyRosterPage;
