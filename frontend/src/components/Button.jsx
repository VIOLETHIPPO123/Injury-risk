import { forwardRef } from "react";
import "./Button.css";

// `variant`: "secondary" (the default, a tinted button), "primary" (solid, the page's main
// action), "ghost" (text only) or "danger". `size`: "md" or "sm".
const Button = forwardRef(function Button(
  { children, onClick, type = "button", variant = "secondary", size = "md", className = "", ...rest },
  ref,
) {
  const classes = ["btn", `btn-${variant}`, size === "sm" && "btn-sm", className].filter(Boolean);
  return (
    <button ref={ref} type={type} className={classes.join(" ")} onClick={onClick} {...rest}>
      {children}
    </button>
  );
});

export default Button;
