import { useState } from "react";
import Button from "./Button";
import "./AuthForm.css";

const MISMATCH = "Passwords don't match";

// The email and password form shared by the sign-in and sign-up pages. `onSubmit(email, password)`
// returns a promise; while it runs the button is disabled, and if it rejects its message is shown.
//
// With `confirmPassword` (sign-up), the password has to be typed twice, exactly the same. Until it
// is, the button is disabled, and once the user has typed in the second field or left it, a
// message under it says the two don't match. That check is the browser's alone: onSubmit still
// gets only the email and the one password.
function AuthForm({ submitLabel, busyLabel = "Please wait…", onSubmit, passwordAutoComplete, confirmPassword = false }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [confirmationTouched, setConfirmationTouched] = useState(false);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const mismatch = confirmPassword && password !== confirmation;
  const showMismatch = mismatch && confirmationTouched;

  function handleSubmit(e) {
    e.preventDefault();
    if (mismatch) return;
    setError(null);
    setSubmitting(true);
    onSubmit(email.trim(), password)
      .catch((err) => setError(err.message))
      .finally(() => setSubmitting(false));
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <label htmlFor="auth-email">Email</label>
      <input
        id="auth-email"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      <label htmlFor="auth-password">Password</label>
      <input
        id="auth-password"
        type="password"
        autoComplete={passwordAutoComplete}
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      {confirmPassword && (
        <>
          <label htmlFor="auth-password-confirm">Confirm password</label>
          <input
            id="auth-password-confirm"
            type="password"
            autoComplete="new-password"
            required
            value={confirmation}
            aria-invalid={showMismatch}
            aria-describedby={showMismatch ? "auth-password-mismatch" : undefined}
            onChange={(e) => {
              setConfirmation(e.target.value);
              setConfirmationTouched(true);
            }}
            onBlur={() => setConfirmationTouched(true)}
          />
          {showMismatch && (
            <p id="auth-password-mismatch" className="auth-field-error">
              {MISMATCH}
            </p>
          )}
        </>
      )}

      {error && (
        <p className="auth-form-error" role="alert">
          {error}
        </p>
      )}

      <Button
        type="submit"
        variant="primary"
        disabled={submitting || mismatch}
        aria-describedby={mismatch && !showMismatch ? "auth-submit-hint" : undefined}
      >
        {submitting ? busyLabel : submitLabel}
      </Button>
      {/* Why the button is off, before the user has reached the second field. */}
      {mismatch && !showMismatch && (
        <p id="auth-submit-hint" className="auth-hint">
          Type the same password in both fields to sign up.
        </p>
      )}
    </form>
  );
}

export default AuthForm;
