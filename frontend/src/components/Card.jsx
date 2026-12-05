import "./Card.css";

// A bordered surface. The home page's feature cards are the reference look.
// as: the element to render ("div", "article", "button", "li"…).
// edge: "top" or "left" draws a 4px stripe in --card-accent (set it with a class or style).
// elevated: adds the shadow. interactive: lifts on hover/focus (for clickable cards).
// padding: "md" (20px) or "sm" (12px 16px, for list rows).
function Card({
  as: Element = "div",
  edge,
  elevated = false,
  interactive = false,
  padding = "md",
  className = "",
  children,
  ...rest
}) {
  const classes = [
    "card",
    `card-pad-${padding}`,
    edge && `card-edge-${edge}`,
    elevated && "card-elevated",
    interactive && "card-interactive",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Element className={classes} {...rest}>
      {children}
    </Element>
  );
}

export default Card;
