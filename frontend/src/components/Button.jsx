import "./Button.css";

// variant: "soft" (tinted accent, the app's everyday button), "solid" (filled accent, the main
// action of a form), "outline" (neutral edge, a secondary action) or "link" (looks like a text
// link: back links and inline navigation). size: "md" or "sm" (compact rows and toolbars).
function Button({
  children,
  onClick,
  type = "button",
  variant = "soft",
  size = "md",
  className = "",
  ...rest
}) {
  const classes = ["btn", `btn-${variant}`, `btn-${size}`, className].filter(Boolean).join(" ");
  return (
    <button type={type} className={classes} onClick={onClick} {...rest}>
      {children}
    </button>
  );
}

export default Button;
