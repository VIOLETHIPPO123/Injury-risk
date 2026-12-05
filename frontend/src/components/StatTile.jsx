import "./StatTile.css";

// A row of stat tiles: a description list, so each label is read with its value.
export function StatGroup({ className = "", children, ...rest }) {
  return (
    <dl className={["stat-group", className].filter(Boolean).join(" ")} {...rest}>
      {children}
    </dl>
  );
}

// One labelled number, inside a StatGroup. size: "md" (player page) or "sm" (player cards).
function StatTile({ label, value, size = "md" }) {
  return (
    <div className={`stat-tile stat-tile-${size}`}>
      <dt className="stat-tile-label">{label}</dt>
      <dd className="stat-tile-value">{value}</dd>
    </div>
  );
}

export default StatTile;
