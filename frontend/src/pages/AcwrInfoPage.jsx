import { Card, PageLayout } from "../components/ui";
import "./AcwrInfoPage.css";

// Mirrors the tiers in utils/acwr.js's riskLevel() — kept as display copy here
// since this page explains the scale rather than computing it from real data.
const RISK_SCALE = [
  {
    tier: "light",
    range: "Below 0.8",
    label: "Light workload",
    detail: "The player is working a lot less than usual right now, or didn't play at all (0.00).",
  },
  {
    tier: "low",
    range: "0.8 to 1.3",
    label: "Normal workload",
    detail: "This game's workload is in line with recent games.",
  },
  {
    tier: "medium",
    range: "1.3 to 1.5",
    label: "Slightly elevated",
    detail: "The player took on noticeably more than their recent average.",
  },
  {
    tier: "high",
    range: "Above 1.5",
    label: "Spiking — high risk",
    detail: "A sudden jump in workload, the biggest known injury red flag.",
  },
];

const DATA_SOURCES = [
  {
    name: "nflverse",
    detail:
      "Every player, their team and depth chart spot, their snap counts game by game, and their weekly roster status, refreshed every week of the season.",
  },
  {
    name: "Public NFL injury reports",
    detail:
      "The official weekly reports (Out, Doubtful, Questionable), as nflverse publishes them: the source of each player's injury history and whether he's expected to play.",
  },
];

function AcwrInfoPage({ onBack }) {
  return (
    <PageLayout
      title="Understanding ACWR"
      back={{ label: "Back to About", onClick: onBack }}
      width="medium"
      className="acwr-info-page"
    >
      <Card className="acwr-explainer">
        <p>
          ACWR stands for <strong>Acute:Chronic Workload Ratio</strong>. In
          plain terms, it compares how hard a player worked in their{" "}
          <strong>most recent game</strong> to how hard they've been working{" "}
          <strong>on average over their last four games</strong>.
        </p>
        <p>
          A sudden jump — playing far more snaps than usual after a quieter
          stretch — is one of the clearest early warning signs for soft-tissue
          injuries like hamstring and groin strains. ACWR turns that jump into
          a single number so it's easy to spot at a glance.
        </p>
        <p>
          A score near <strong>1.0</strong> means the player's workload
          hasn't changed much. Scores much higher or lower than that mean
          something changed — either a big workload spike, or the player
          easing back in after time away.
        </p>
        <p>
          A game the player's team played without him counts as <strong>0 snaps</strong>, so
          his first game back shows the spike. A bye week doesn't count at all. Players on
          IR, Out or Doubtful show an injury tag instead of a score.
        </p>
      </Card>

      <section aria-labelledby="acwr-scale-title">
        <h2 id="acwr-scale-title">The risk scale</h2>
        <ul className="acwr-scale">
          {RISK_SCALE.map((step) => (
            <Card as="li" key={step.label} tone={step.tier} className="acwr-scale-item">
              <span className="acwr-scale-range">{step.range}</span>
              <span className={`acwr-scale-label tone-${step.tier}`}>{step.label}</span>
              <span className="acwr-scale-detail">{step.detail}</span>
            </Card>
          ))}
        </ul>
      </section>

      <section aria-labelledby="data-sources-title">
        <h2 id="data-sources-title">Where our data comes from</h2>
        <Card as="ul" className="data-sources">
          {DATA_SOURCES.map((source) => (
            <li key={source.name}>
              <strong>{source.name}</strong> — {source.detail}
            </li>
          ))}
        </Card>
      </section>
    </PageLayout>
  );
}

export default AcwrInfoPage;
