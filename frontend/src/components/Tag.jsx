import "./Tag.css";

// A short label. variant: "code" (monospace on a quiet panel: team, position, lineup slot),
// "accent" (outlined pill: "On my roster") or "solid" (filled pill: "Admin").
// size: "md" (12px) or "sm" (10px, for the tight player cards).
function Tag({ variant = "code", size = "md", className = "", children, ...rest }) {
  const classes = ["tag", `tag-${variant}`, `tag-${size}`, className].filter(Boolean).join(" ");
  return (
    <span className={classes} {...rest}>
      {children}
    </span>
  );
}

export default Tag;
