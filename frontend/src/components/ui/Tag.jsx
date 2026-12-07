import "./Tag.css";

// A short label: a team, a position, a slot, a status. `tone`: "neutral" (default), "accent", a
// risk tier ("low", "medium", "high"), "injured" or "caution". `mono` sets it in the code font,
// for codes like "KC" or "QB".
function Tag({ tone = "neutral", mono = false, className = "", children, ...rest }) {
  const classes = ["tag", `tag-${tone}`, mono && "tag-mono", className].filter(Boolean);
  return (
    <span className={classes.join(" ")} {...rest}>
      {children}
    </span>
  );
}

export default Tag;
