import { useEffect } from "react";
import Button from "../Button";
import "./Toast.css";

// A short message at the bottom of the screen, where it's seen wherever the user has scrolled:
// `toast` is { kind: "success" | "error", text, action?: { label, onClick } }. A success hides
// itself after `duration` ms; an error stays until dismissed.
function Toast({ toast, onDismiss, duration = 8000 }) {
  useEffect(() => {
    if (!toast || toast.kind === "error") return undefined;
    const timer = setTimeout(onDismiss, duration);
    return () => clearTimeout(timer);
  }, [toast, onDismiss, duration]);

  if (!toast) return null;
  const error = toast.kind === "error";
  return (
    <div className={`toast toast-${toast.kind}`} role={error ? "alert" : "status"}>
      <p className="toast-text">{toast.text}</p>
      {toast.action && (
        <Button
          variant="ghost"
          size="sm"
          className="toast-action"
          onClick={() => {
            toast.action.onClick();
            onDismiss();
          }}
        >
          {toast.action.label}
        </Button>
      )}
      <button type="button" className="toast-close" aria-label="Dismiss" onClick={onDismiss}>
        ×
      </button>
    </div>
  );
}

export default Toast;
