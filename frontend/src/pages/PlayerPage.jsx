import { useEffect, useRef, useState } from "react";
import AcwrTrendChart from "../components/AcwrTrendChart";
import { Button, Card, PageLayout, StatGroup, StatTile, Table, Tag } from "../components/ui";
import InjuryHistory from "../components/InjuryHistory";
import { InjuryTag } from "../components/InjuryTag";
import { getInjuries, getLatestInjuryReport } from "../services/injuryService";
import { getWorkload } from "../services/workloadService";
import { calculateAcwr, riskLevel } from "../utils/acwr";
import { isRosterEligible } from "../utils/rosterFormats";
import { injuryTag, isInjured, isQuestionable, questionableLabel, questionableTag } from "../utils/availability";
import { compareVerdict, comparisonRows, saferColumn } from "../utils/comparison";
import {
  compareCandidates,
  positionGroup,
  positionsInGroup,
} from "../utils/positionGroup";
import SearchPage from "./SearchPage";
import "./PlayerPage.css";

// Loads one player's data with `load(playerId)`: { data, error }, data null while loading.
// Tagged with the player it belongs to, so a previous player's data never shows.
function usePlayerData(load, playerId) {
  const [state, setState] = useState({ playerId: null, data: null, error: null });

  useEffect(() => {
    if (playerId === undefined) return;
    // Ignore a response that arrives after the page moved on to another player.
    let ignore = false;

    load(playerId)
      .then((data) => {
        if (!ignore) setState({ playerId, data, error: null });
      })
      .catch((err) => {
        if (!ignore) setState({ playerId, data: null, error: err.message });
      });

    return () => {
      ignore = true;
    };
  }, [load, playerId]);

  const current = state.playerId === playerId;
  return { data: current ? state.data : null, error: current ? state.error : null };
}

// The two players side by side. The safer start's column is marked in green; in the ACWR and
// risk rows the riskier value is marked "▲ riskier" in red (in words too, not only color).
// Snap counts are never marked: more snaps isn't more risk on its own.
function SideBySide({ player, other, onClear }) {
  const rows = comparisonRows(player, other);
  const safer = saferColumn(player, other);
  const pair = [player, other];
  const columnClass = (column, extra) =>
    [safer === column && "safer", extra].filter(Boolean).join(" ") || undefined;

  return (
    <section className="side-by-side" aria-label="Side-by-side comparison" tabIndex={-1}>
      <Table>
        <thead>
          <tr>
            <td />
            {pair.map((p, column) => (
              <th key={p.id} scope="col" className={columnClass(column)}>
                {p.name}
                {safer === column && <span className="safer-mark" aria-hidden="true">✓ Safer start</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              {row.values.map((value, column) => (
                <td key={column} className={columnClass(column, row.riskier === column && "riskier")}>
                  {r === 0 && isInjured(pair[column]) ? <InjuryTag player={pair[column]} /> : value}
                  {row.riskier === column && <span className="riskier-mark"> ▲ riskier</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="side-by-side-verdict">{compareVerdict(player, other)}</p>
      <Button variant="ghost" size="sm" onClick={onClear}>Compare someone else</Button>
    </section>
  );
}

const FOCUSABLE = "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])";

// `rosteredPlayers` are the players on the user's roster, each with the `slot` they fill.
// A dialog over a dimmed page: focus goes to its heading when it opens and stays inside it;
// Escape, Close or a click on the dimmed page closes it (and the page puts focus back on
// Compare). Picking a player moves focus to the comparison.
function ComparePanel({ player, players, rosteredPlayers, onClose }) {
  // The chosen player, from the roster list or the fallback search.
  const [compared, setCompared] = useState(null);
  const comparedId = compared?.id;
  const group = positionGroup(player.position);
  const candidates = compareCandidates(player, rosteredPlayers);
  const panelRef = useRef(null);
  const headingRef = useRef(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    if (compared) panelRef.current?.querySelector(".side-by-side")?.focus();
  }, [compared]);

  function handleKeyDown(e) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab") return;
    // Keep Tab inside the dialog.
    const focusable = [...panelRef.current.querySelectorAll(FOCUSABLE)].filter((el) => !el.disabled);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === headingRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <>
      {/* Clicking the dimmed page closes the dialog; keyboard users have Escape and Close. */}
      <div className="compare-scrim" aria-hidden="true" onClick={onClose} />
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <aside
        ref={panelRef}
        className="compare-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Compare with my roster"
        onKeyDown={handleKeyDown}
      >
      <div className="compare-panel-header">
        <h2 ref={headingRef} tabIndex={-1}>Compare {group}</h2>
        <Button variant="ghost" size="sm" onClick={onClose}>Close</Button>
      </div>

      {compared && (
        <SideBySide
          player={player}
          other={compared}
          onClear={() => setCompared(null)}
        />
      )}

      {candidates.length > 0 ? (
        <ul className="compare-panel-list">
          {candidates.map((other) => {
            const acwr = calculateAcwr(
              other.snapsLastGame,
              other.snapsLast4Games,
            );
            const risk = riskLevel(acwr);
            return (
              <Card as="li" key={other.id} tone={isInjured(other) ? "injured" : risk.tier} className="compare-panel-item">
                <span className="compare-panel-name">{other.name}</span>
                <span className="compare-panel-meta">
                  {/* Like My Roster: skip the position when the slot already says it. */}
                  {[other.slot?.label, other.team, other.position]
                    .filter((part, i, parts) => part && (i !== 2 || part !== parts[0]))
                    .join(" · ")}
                </span>
                {isInjured(other) ? (
                  <InjuryTag player={other} className="compare-panel-acwr" />
                ) : (
                  <span className="compare-panel-acwr">
                    ACWR {acwr === null ? "—" : acwr.toFixed(2)} · {risk.label}
                    {isQuestionable(other) && (
                      <Tag tone="caution" className="questionable-tag" aria-label={questionableLabel(other)}>
                        {questionableTag(other)}
                      </Tag>
                    )}
                  </span>
                )}
                <Button
                  size="sm"
                  variant={other.id === comparedId ? "primary" : "secondary"}
                  aria-label={`Compare with ${other.name}`}
                  aria-pressed={other.id === comparedId}
                  onClick={() => setCompared(other)}
                >
                  {other.id === comparedId ? "✓ Comparing" : "Compare"}
                </Button>
              </Card>
            );
          })}
        </ul>
      ) : (
        <div className="compare-panel-fallback">
          <p className="compare-panel-empty">
            No other {group} players on your roster.
          </p>
          <p>Search for a {group} player to compare against instead.</p>
          <SearchPage
            players={players.filter((other) => other.id !== player.id)}
            lockedPositions={positionsInGroup(group)}
            onSelectPlayer={setCompared}
          />
        </div>
      )}
      </aside>
    </>
  );
}

// The week of the newest injury report, the same for every player: loaded once per page, and
// left out if it can't be loaded.
function useLatestReport() {
  const [report, setReport] = useState(null);

  useEffect(() => {
    let ignore = false;
    getLatestInjuryReport()
      .then((latest) => {
        if (!ignore) setReport(latest);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, []);

  return report;
}

// The player's roster status beside Compare: "On my roster", or a button to add him when his
// position can be rostered. `roster` is the same { ids, isFull, limit, onAdd } the cards get
// (signed out, onAdd leads to sign-in).
function RosterAction({ player, roster }) {
  if (!roster) return null;
  if (roster.ids.has(player.id)) {
    return <Tag tone="accent" className="player-page-on-roster">✓ On my roster</Tag>;
  }
  if (!isRosterEligible(player.position)) return null;
  return (
    <Button variant="primary" disabled={roster.isFull} onClick={() => roster.onAdd(player.id)}>
      {roster.isFull ? `Roster full (${roster.limit})` : "Add to roster"}
    </Button>
  );
}

// backLabel names wherever onBack returns to (the search page or the team roster).
function PlayerPage({
  player,
  players = [],
  rosteredPlayers = [],
  onBack,
  backLabel = "Back to team",
  roster,
}) {
  const [compareOpen, setCompareOpen] = useState(false);
  const compareButton = useRef(null);
  const playerId = player?.id;
  const injuries = usePlayerData(getInjuries, playerId);
  const workload = usePlayerData(getWorkload, playerId);
  const latestReport = useLatestReport();

  const back = { label: backLabel, onClick: onBack };
  if (!player) {
    return <PageLayout title="No player found." back={back} width="medium" className="player-page" />;
  }

  const { name, team, position, snapsLastGame, snapsLast4Games } = player;
  const acwr = calculateAcwr(snapsLastGame, snapsLast4Games);
  const risk = riskLevel(acwr);
  const chronicAvg = snapsLast4Games ? Math.round(snapsLast4Games / 4) : null;
  const injured = isInjured(player);
  const tone = injured ? "injured" : risk.tier;

  return (
    <PageLayout
      title={name}
      subtitle={
        <span className="player-page-tags">
          <Tag mono className="team">{team}</Tag>
          <Tag mono className="position">{position}</Tag>
        </span>
      }
      back={back}
      actions={
        <>
          <RosterAction player={player} roster={roster} />
          <Button
            ref={compareButton}
            aria-haspopup="dialog"
            aria-expanded={compareOpen}
            onClick={() => setCompareOpen(true)}
          >
            Compare
          </Button>
        </>
      }
      width="medium"
      className={`player-page tone-${tone}`}
    >
      {compareOpen && (
        <ComparePanel
          player={player}
          players={players}
          rosteredPlayers={rosteredPlayers}
          onClose={() => {
            setCompareOpen(false);
            setTimeout(() => compareButton.current?.focus(), 0);
          }}
        />
      )}

      <div className="player-page-summary">
        <Card tone={tone} className="player-page-acwr">
          <span className="player-page-acwr-caption">{injured ? "Status" : "ACWR"}</span>
          {injured ? (
            <>
              <InjuryTag player={player} className="player-page-acwr-value" />
              <span className="player-page-acwr-label">Not expected to play, so no workload score.</span>
            </>
          ) : (
            <>
              <span className="player-page-acwr-value">{acwr === null ? "—" : acwr.toFixed(2)}</span>
              <span className="player-page-acwr-label">{risk.label}</span>
              {isQuestionable(player) && (
                <Tag tone="caution" className="questionable-tag" aria-label={questionableLabel(player)}>
                  {questionableTag(player)}
                </Tag>
              )}
            </>
          )}
        </Card>

        <StatGroup className="player-page-stats">
          <StatTile label="Snaps last game" value={snapsLastGame} />
          <StatTile label="4-game avg" value={chronicAvg === null ? "—" : chronicAvg} />
          <StatTile label="4-game total" value={snapsLast4Games} />
        </StatGroup>
      </div>

      <AcwrTrendChart
        games={workload.data}
        error={workload.error}
        pausedBecause={injured ? injuryTag(player) : null}
      />

      <InjuryHistory injuries={injuries.data} error={injuries.error}>
        {latestReport && (
          <p className="player-page-report-date">
            Injury data as of the week {latestReport.week} report ({latestReport.season} season).
          </p>
        )}
      </InjuryHistory>

      <p className="player-page-note">
        ACWR (Acute:Chronic Workload Ratio) compares the most recent game's workload with the
        average of the last four. A missed game counts as 0 snaps; a bye doesn't count.
      </p>
    </PageLayout>
  );
}

export default PlayerPage;
