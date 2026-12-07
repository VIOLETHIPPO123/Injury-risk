import "./StatTile.css";

// A labelled number, e.g. "Last game: 66". Goes in a StatGroup, which is the <dl> around them.
// `tone` colors the value by risk tier ("low", "medium", "high", "unknown").
export function StatTile({ label, value, tone, size = "md" }) {
  return (
    <div className={`stat-tile stat-tile-${size}`}>
      <dt>{label}</dt>
      <dd className={tone ? `tone-${tone}` : undefined}>{value}</dd>
    </div>
  );
}

export function StatGroup({ children, className = "" }) {
  return <dl className={`stat-group ${className}`.trim()}>{children}</dl>;
}
