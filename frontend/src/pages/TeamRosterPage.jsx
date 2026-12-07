import { useState } from "react";
import PlayerCard from "../components/PlayerCard";
import { PageLayout, Tag } from "../components/ui";
import { teamName } from "../data/teamNames";
import { createFormation } from "../utils/formation";
import {
  OFFENSE,
  DEFENSE,
  SPECIAL_TEAMS,
} from "../utils/formationDefinitions";
import "./TeamRosterPage.css";

const UNITS = [
  { id: "offense", label: "Offense", formation: OFFENSE },
  { id: "defense", label: "Defense", formation: DEFENSE },
  { id: "special-teams", label: "Special Teams", formation: SPECIAL_TEAMS },
];

function TeamRosterContent({
  team,
  players,
  onBack,
  onPlayerClick,
  roster,
  unit: initialUnit = "offense",
}) {
  const [selectedUnit, setSelectedUnit] = useState(initialUnit);

  const teamPlayers = players.filter((p) => p.team === team);
  const active = UNITS.find((u) => u.id === selectedUnit) ?? UNITS[0];
  const rows = createFormation(teamPlayers, active.formation);

  // Rows with no players aren't rendered (e.g. a unit missing a whole position group).
  const renderRow = (row) =>
    row.players.length > 0 && (
      <div key={row.name} className={`formation-row ${row.name}`}>
        {row.players.map((player) => (
          <PlayerCard
            key={player.id}
            {...player}
            onClick={() => onPlayerClick(player)}
            roster={roster}
          />
        ))}
      </div>
    );

  return (
    <PageLayout
      title={teamName(team)}
      subtitle={
        <>
          <Tag mono>{team}</Tag> Starters only, from the newest depth chart.
        </>
      }
      back={{ label: "Back to teams", onClick: onBack }}
      width="full"
      className="team-roster-page"
    >
      <div className="unit-toggle" role="group" aria-label="Lineup unit">
        {UNITS.map((u) => (
          <button
            key={u.id}
            type="button"
            className={`unit-toggle-button ${u.id === active.id ? "active" : ""}`}
            aria-pressed={u.id === active.id}
            onClick={() => setSelectedUnit(u.id)}
          >
            {u.label}
          </button>
        ))}
      </div>

      <div className={`player-grid ${active.id}-formation`}>
        {rows.map(renderRow)}
      </div>
    </PageLayout>
  );
}

function TeamRosterPage(props) {
  return <TeamRosterContent key={props.team} {...props} />;
}

export default TeamRosterPage;
