import { useState } from "react";
import "./FilterChips.css";

// A labelled group of toggle chips. Clicking a chip adds or removes it from `selected`; any
// number can be on at once. `labelFor(option)` is what a chip shows (default: the option) and
// `titleFor(option)` its tooltip. With `primary`, only those options show at first, then a
// "More" button shows the rest; a selected option always shows.
function FilterChips({ label, options, selected, onChange, labelFor = (o) => o, titleFor, primary, moreLabel = "More" }) {
  const [showAll, setShowAll] = useState(false);

  function toggle(option) {
    onChange(
      selected.includes(option)
        ? selected.filter((value) => value !== option)
        : [...selected, option],
    );
  }

  const ordered = primary
    ? [...primary.filter((o) => options.includes(o)), ...options.filter((o) => !primary.includes(o))]
    : options;
  const hidden = primary && !showAll
    ? ordered.filter((o) => !primary.includes(o) && !selected.includes(o))
    : [];
  const shown = ordered.filter((o) => !hidden.includes(o));

  return (
    <fieldset className="filter-chips">
      <legend>{label}</legend>
      {shown.map((option) => {
        const isSelected = selected.includes(option);
        return (
          <button
            key={option}
            type="button"
            className={`filter-chip ${isSelected ? "selected" : ""}`}
            aria-pressed={isSelected}
            title={titleFor?.(option)}
            onClick={() => toggle(option)}
          >
            {labelFor(option)}
          </button>
        );
      })}
      {primary && ordered.length > primary.length && (
        <button
          type="button"
          className="filter-chip filter-chip-more"
          aria-expanded={showAll}
          onClick={() => setShowAll((all) => !all)}
        >
          {showAll ? "Fewer" : `${moreLabel} (${hidden.length})`}
        </button>
      )}
    </fieldset>
  );
}

export default FilterChips;
