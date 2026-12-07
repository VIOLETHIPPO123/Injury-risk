import "./Card.css";

// A surface that groups related content. `tone` tints it: a risk tier ("low", "medium", "high",
// "unknown"), "injured", "accent" or "caution"; none is a plain card. `as` picks the element.
function Card({ as: Element = "div", tone, padded = true, className = "", children, ...rest }) {
  const classes = ["card", tone && `card-${tone}`, padded && "card-padded", className].filter(Boolean);
  return (
    <Element className={classes.join(" ")} {...rest}>
      {children}
    </Element>
  );
}

export default Card;
