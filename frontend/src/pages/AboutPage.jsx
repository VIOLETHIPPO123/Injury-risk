import Button from "../components/Button";
import PageLayout from "../components/PageLayout";
import "./AboutPage.css";

function AboutPage({ onNavigateToAcwr }) {
  return (
    <PageLayout title="About Sidelined" width="md" className="about-page">
      <p>
        Sidelined helps fantasy football managers spot hidden injury risk
        before it costs them a season, surfacing each player's workload-based
        risk score so keeper and trade decisions aren't a guessing game.
      </p>
      <div className="acwr-link">
        <Button variant="link" onClick={onNavigateToAcwr}>
          What is ACWR? →
        </Button>
      </div>
    </PageLayout>
  );
}

export default AboutPage;
