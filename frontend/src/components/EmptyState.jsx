import "./EmptyState.css";

// What a list or section shows when there's nothing in it yet: a message, with an optional
// title above it and an optional action (a Button) below.
function EmptyState({ title, action, className = "", children, ...rest }) {
  return (
    <div className={["empty-state", className].filter(Boolean).join(" ")} {...rest}>
      {title && <p className="empty-state-title">{title}</p>}
      {children && <p className="empty-state-message">{children}</p>}
      {action && <div className="empty-state-action">{action}</div>}
    </div>
  );
}

export default EmptyState;
