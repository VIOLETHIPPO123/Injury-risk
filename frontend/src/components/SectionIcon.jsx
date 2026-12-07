import { ICONS } from "./sectionIcons";

// A section's icon on its own, e.g. beside a page title. Decorative: the title says it in words.
export function SectionIcon({ id, className = "" }) {
  if (!ICONS[id]) return null;
  return (
    <svg
      className={className}
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONS[id]}
    </svg>
  );
}
