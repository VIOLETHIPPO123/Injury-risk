import "./PlayerCard.css";
import { calculateAcwr, riskLevel } from "../utils/acwr";
import { isInjured, isQuestionable, questionableLabel, questionableTag } from "../utils/availability";
import { InjuryTag } from "./InjuryTag";
import { Tag } from "./ui";
import { isRosterEligible } from "../utils/rosterFormats";

// The controls inside a card. A click on one is that control's, not one that opens the player.
const CONTROLS = "button, a, input, select, textarea";

// One player, as a card in a grid. His name is the button that opens his page (with Tab and
// Enter); a click anywhere else on the card does too, for the mouse. `roster`
// ({ ids, isFull, limit, onAdd }) turns on the roster controls: an "On my roster" badge for
// rostered players, otherwise an add button for players in eligible positions. A rostered
// player's card also gets a ring in the accent color and a "✓ Mine" corner, so the user's own
// players stand out in a grid at a glance; the badge says it in words too, not only in color.
// The footer row is always there, so cards in a row line up whether they have a button or not.
function PlayerCard({
  id,
  name,
  team,
  position,
  snapsLastGame,
  snapsLast4Games,
  availability,
  injury,
  onClick,
  roster,
}) {
  const acwr = calculateAcwr(snapsLastGame, snapsLast4Games);
  const risk = riskLevel(acwr);
  const status = { availability, injury };
  const injured = isInjured(status);
  const isRostered = roster?.ids.has(id) ?? false;
  const canAdd = roster && !isRostered && isRosterEligible(position);
  const average = snapsLast4Games ? Math.round(snapsLast4Games / 4) : null;

  return (
    // The name button is the keyboard way in; this click is a bigger target for the mouse.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <article
      className={`player-card ${injured ? "injured" : `risk-${risk.tier}`}${onClick ? " openable" : ""}${
        isRostered ? " on-roster" : ""
      }`}
      onClick={(e) => {
        if (onClick && !e.target.closest(CONTROLS)) onClick();
      }}
    >
      {isRostered && (
        <span className="player-card-mine" aria-hidden="true">
          ✓ Mine
        </span>
      )}
      <header className="player-card-header">
        <h2>
          {onClick ? (
            <button type="button" className="player-card-name" onClick={onClick}>
              {name}
            </button>
          ) : (
            name
          )}
        </h2>
        <div className="player-card-tags">
          <Tag mono className="team">{team}</Tag>
          <Tag mono className="position">{position}</Tag>
        </div>
      </header>

      {/* An injured player isn't a risk score: his tag replaces the ACWR. */}
      {injured ? (
        <div className="acwr">
          <InjuryTag player={status} />
        </div>
      ) : (
        <div className={`acwr risk-${risk.tier}`}>
          <span className="acwr-caption">ACWR</span>
          <span className="acwr-value">{acwr === null ? "—" : acwr.toFixed(2)}</span>
          <span className="acwr-label">{risk.label}</span>
          {isQuestionable(status) && (
            <Tag tone="caution" className="questionable-tag" aria-label={questionableLabel(status)}>
              {questionableTag(status)}
            </Tag>
          )}
        </div>
      )}

      <dl className="snaps">
        <div>
          <dt>Snaps last game</dt>
          <dd>{snapsLastGame}</dd>
        </div>
        <div>
          <dt>4-game avg</dt>
          <dd>{average === null ? "—" : average}</dd>
        </div>
      </dl>

      <div className="player-card-footer">
        {isRostered && <Tag tone="accent" className="roster-badge">On my roster</Tag>}
        {canAdd && (
          <button
            type="button"
            className="roster-add"
            disabled={roster.isFull}
            onClick={() => roster.onAdd(id)}
          >
            {roster.isFull ? `Roster full (${roster.limit})` : "Add to roster"}
          </button>
        )}
      </div>
    </article>
  );
}

export default PlayerCard;
