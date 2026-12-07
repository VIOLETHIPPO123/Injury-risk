import AuthForm from "../components/AuthForm";
import GoogleSignInButton from "../components/GoogleSignInButton";
import { Card, PageLayout } from "../components/ui";
import { signIn as defaultSignIn } from "../services/authService";

// Supabase's own words for a wrong email or password, put plainly.
function friendlier(error) {
  if (/invalid login credentials/i.test(error.message)) {
    throw new Error("That email and password don't match. Try again, or create an account.");
  }
  throw error;
}

// `notice` explains why the user is here (e.g. their session expired). `onSignedIn` runs once the
// token is stored. `onGoogle` leaves for Google sign-in. `signIn` is the service call, swappable in tests.
function SignInPage({ notice, onSignedIn, onSwitchToSignUp, onGoogle, signIn = defaultSignIn }) {
  return (
    <PageLayout title="Sign in" width="narrow" className="auth-page">
      {notice && (
        <p className="auth-notice" role="status">
          {notice}
        </p>
      )}
      <Card>
        <AuthForm
          submitLabel="Sign in"
          busyLabel="Signing in…"
          passwordAutoComplete="current-password"
          onSubmit={(email, password) => signIn(email, password).then(onSignedIn).catch(friendlier)}
        />
        {onGoogle && <GoogleSignInButton onClick={onGoogle} />}
      </Card>
      <p className="auth-switch">
        New here?{" "}
        <button type="button" onClick={onSwitchToSignUp}>
          Create an account
        </button>
      </p>
    </PageLayout>
  );
}

export default SignInPage;
