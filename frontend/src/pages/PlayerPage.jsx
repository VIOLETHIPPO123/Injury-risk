import { useEffect, useState } from "react";
import AcwrTrendChart from "../components/AcwrTrendChart";
import { Button, Card, PageLayout, StatGroup, StatTile, Table, Tag } from "../components/ui";
import InjuryHistory from "../components/InjuryHistory";
import { InjuryTag, QuestionableBadge } from "../components/InjuryTag";
import { getInjuries, getLatestInjuryReport } from "../services/injuryService";
import { getWorkload } from "../services/workloadService";
import { calculateAcwr, riskLevel } from "../utils/acwr";
import { isInjured } from "../utils/availability";
import { compareVerdict, comparisonRows } from "../utils/comparison";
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

function SideBySide({ player, other, onClear }) {
  const rows = comparisonRows(player, other);

  return (
    <section className="side-by-side" aria-label="Side-by-side comparison">
      <Table>
        <thead>
          <tr>
            <td />
            <th scope="col">{player.name}</th>
            <th scope="col">{other.name}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              {row.values.map((value, column) => (
                <td
                  key={column}
                  className={row.riskier === column ? "riskier" : undefined}
                >
                  {value}
                  {row.riskier === column && (
                    <span className="visually-hidden"> (riskier)</span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </Table>
      <p className="side-by-side-verdict">{compareVerdict(player, other)}</p>
      <Button variant="ghost" size="sm" onClick={onClear}>Clear comparison</Button>
    </section>
  );
}

// `rosteredPlayers` are the players on the user's roster, each with the `slot` they fill.
function ComparePanel({ player, players, rosteredPlayers, onClose }) {
  // The chosen player, from the roster list or the fallback search.
  const [compared, setCompared] = useState(null);
  const comparedId = compared?.id;
  const group = positionGroup(player.position);
  const candidates = compareCandidates(player, rosteredPlayers);

  return (
    <aside className="compare-panel" aria-label="Compare with my roster">
      <div className="compare-panel-header">
        <h2>Compare {group}</h2>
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
                    <QuestionableBadge player={other} />
                  </span>
                )}
                <Button
                  size="sm"
                  aria-label={`Compare with ${other.name}`}
                  disabled={other.id === comparedId}
                  onClick={() => setCompared(other)}
                >
                  {other.id === comparedId ? "Comparing" : "Compare"}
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

// backLabel names wherever onBack returns to (the search page or the team roster).
function PlayerPage({
  player,
  players = [],
  rosteredPlayers = [],
  onBack,
  backLabel = "Back to team page",
}) {
  const [compareOpen, setCompareOpen] = useState(false);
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
  const chronicAvg = snapsLast4Games ? snapsLast4Games / 4 : null;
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
        <Button aria-expanded={compareOpen} onClick={() => setCompareOpen(true)}>
          Compare
        </Button>
      }
      width="medium"
      className={`player-page tone-${tone}`}
    >
      {compareOpen && (
        <ComparePanel
          player={player}
          players={players}
          rosteredPlayers={rosteredPlayers}
          onClose={() => setCompareOpen(false)}
        />
      )}

      <div className="player-page-summary">
        <Card tone={tone} className="player-page-acwr">
          <span className="player-page-acwr-caption">ACWR</span>
          {injured ? (
            <>
              <InjuryTag player={player} className="player-page-acwr-value" />
              <span className="player-page-acwr-label">Not expected to play: no ACWR</span>
            </>
          ) : (
            <>
              <span className="player-page-acwr-value">
                {acwr === null ? "—" : acwr.toFixed(2)}
                <QuestionableBadge player={player} />
              </span>
              <span className="player-page-acwr-label">{risk.label}</span>
            </>
          )}
        </Card>

        <StatGroup className="player-page-stats">
          <StatTile label="Last game" value={snapsLastGame} />
          <StatTile label="Last 4 games" value={snapsLast4Games} />
          <StatTile label="Last 4 games (avg)" value={chronicAvg === null ? "—" : chronicAvg.toFixed(2)} />
        </StatGroup>
      </div>

      <AcwrTrendChart games={workload.data} error={workload.error} />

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
