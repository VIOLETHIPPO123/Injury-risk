import { Card, PageLayout } from "../components/ui";
import { DIVISIONS } from "../data/divisions";
import { teamName } from "../data/teamNames";
import "./RostersPage.css";

// Every team, by conference and division. Picking one opens its lineup.
function RostersPage({ onTeamClick }) {
  return (
    <PageLayout title="Teams" subtitle="Pick a team to see its starters." width="wide" className="rosters-page">
      <div className="conference-groups">
        {Object.entries(DIVISIONS).map(([conference, divisions]) => (
          <Card as="section" className="conference-group" key={conference} aria-label={conference}>
            <h2>{conference}</h2>

            {Object.entries(divisions).map(([division, teams]) => (
              <div className="division-group" key={division}>
                <h3>
                  {conference} {division}
                </h3>

                <div className="team-buttons">
                  {teams.map((team) => (
                    <button
                      key={team}
                      type="button"
                      className="team-button"
                      title={teamName(team)}
                      onClick={() => onTeamClick(team)}
                    >
                      {team}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </Card>
        ))}
      </div>
    </PageLayout>
  );
}

export default RostersPage;
