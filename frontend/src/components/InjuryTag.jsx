import { injuryTag, isInjured, isQuestionable, questionableLabel } from "../utils/availability";
import { Tag } from "./ui";
import "./InjuryTag.css";

// Shown wherever a player's ACWR would be, when he is injured (IR, Out or Doubtful): "IR" or
// "OUT: Hamstring". Nothing for anyone else.
export function InjuryTag({ player, className = "" }) {
  if (!isInjured(player)) return null;
  return (
    <Tag tone="injured" className={`injury-tag ${className}`.trim()}>
      {injuryTag(player)}
    </Tag>
  );
}

// The small "Q" next to a questionable player's ACWR. Nothing for anyone else.
export function QuestionableBadge({ player }) {
  if (!isQuestionable(player)) return null;
  const label = questionableLabel(player);
  return (
    <abbr className="questionable-badge" title={label} aria-label={label}>
      Q
    </abbr>
  );
}
