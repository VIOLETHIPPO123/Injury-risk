import "./EmptyState.css";

// What a section shows when it has nothing yet: a short line, an optional explanation, and an
// optional action (a button).
function EmptyState({ title, children, action, className = "" }) {
  return (
    <div className={`empty-state ${className}`.trim()}>
      <p className="empty-state-title">{title}</p>
      {children && <p className="empty-state-detail">{children}</p>}
      {action && <div className="empty-state-action">{action}</div>}
    </div>
  );
}

export default EmptyState;
