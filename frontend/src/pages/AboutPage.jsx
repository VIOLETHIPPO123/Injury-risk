import { Button, Card, PageLayout } from "../components/ui";
import "./AboutPage.css";

function AboutPage({ onNavigateToAcwr }) {
  return (
    <PageLayout title="About Sidelined" width="medium" className="about-page">
      <Card className="about-card">
        <p>
          Sidelined helps fantasy football managers spot hidden injury risk
          before it costs them a season, surfacing each player's workload-based
          risk score so keeper and trade decisions aren't a guessing game.
        </p>
        <p>
          Every player's snap counts, depth chart spot, injury reports and roster
          status come from nflverse and are refreshed through the season.
        </p>
        <div className="acwr-link">
          <Button onClick={onNavigateToAcwr}>What is ACWR? →</Button>
        </div>
      </Card>
    </PageLayout>
  );
}

export default AboutPage;
