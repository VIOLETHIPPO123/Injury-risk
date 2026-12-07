import { ICONS } from "./sectionIcons";
import "./FeatureCards.css";

const STAGGER_MS = 120;

// Colored shortcut cards for the homepage. Each rises in after `delay`, a step apart.
// The animation only moves and fades them, so they are clickable from the first frame.
function FeatureCards({ items, delay = 0 }) {
  return (
    <div className="feature-cards">
      {items.map(({ id, label, detail, onClick }, i) => (
        <button
          key={id}
          type="button"
          className={`feature-card feature-card-${id}`}
          style={{ animationDelay: `${delay + i * STAGGER_MS}ms` }}
          onClick={onClick}
        >
          <span className="feature-card-icon" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {ICONS[id]}
            </svg>
          </span>
          <span className="feature-card-label">{label}</span>
          <span className="feature-card-detail">{detail}</span>
        </button>
      ))}
    </div>
  );
}

export default FeatureCards;
