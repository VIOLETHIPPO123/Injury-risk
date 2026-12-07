import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";
import SignUpPage from "./SignUpPage";

async function signUpAs(user, email, password) {
  await user.type(screen.getByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Password"), password);
  await user.type(screen.getByLabelText("Confirm password"), password);
  await user.click(screen.getByRole("button", { name: "Sign up" }));
}

test("a sign-up that signs straight in reports success", async () => {
  const user = userEvent.setup();
  const signUp = vi.fn().mockResolvedValue({ signedIn: true });
  const onSignedIn = vi.fn();
  render(<SignUpPage signUp={signUp} onSignedIn={onSignedIn} onSwitchToSignIn={vi.fn()} />);

  await signUpAs(user, "new@example.com", "secret123");

  expect(signUp).toHaveBeenCalledWith("new@example.com", "secret123");
  expect(onSignedIn).toHaveBeenCalled();
});

test("a sign-up that needs email confirmation says so instead", async () => {
  const user = userEvent.setup();
  const onSignedIn = vi.fn();
  render(
    <SignUpPage
      signUp={vi.fn().mockResolvedValue({ signedIn: false })}
      onSignedIn={onSignedIn}
      onSwitchToSignIn={vi.fn()}
    />,
  );

  await signUpAs(user, "new@example.com", "secret123");

  expect(await screen.findByRole("status")).toHaveTextContent("Check your email");
  expect(onSignedIn).not.toHaveBeenCalled();
});

test("shows why the account couldn't be made", async () => {
  const user = userEvent.setup();
  render(
    <SignUpPage
      signUp={vi.fn().mockRejectedValue(new Error("User already registered"))}
      onSignedIn={vi.fn()}
      onSwitchToSignIn={vi.fn()}
    />,
  );

  await signUpAs(user, "fan@example.com", "secret123");

  expect(await screen.findByRole("alert")).toHaveTextContent("User already registered");
});

// ---------- Password confirmation (DEV-120) ----------

describe("confirming the password", () => {
  const signUpButton = () => screen.getByRole("button", { name: "Sign up" });
  const confirmField = () => screen.getByLabelText("Confirm password");

  function renderPage(signUp = vi.fn().mockResolvedValue({ signedIn: true })) {
    render(<SignUpPage signUp={signUp} onSignedIn={vi.fn()} onSwitchToSignIn={vi.fn()} />);
    return signUp;
  }

  async function fill(user, password, confirmation) {
    await user.type(screen.getByLabelText("Email"), "new@example.com");
    await user.type(screen.getByLabelText("Password"), password);
    if (confirmation !== undefined) await user.type(confirmField(), confirmation);
  }

  test("has Password and Confirm password fields, both hidden as typed", () => {
    renderPage();

    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
    expect(confirmField()).toHaveAttribute("type", "password");
  });

  test("matching passwords enable Sign up, and submitting sends the one password", async () => {
    const user = userEvent.setup();
    const signUp = renderPage();

    await fill(user, "secret123", "secret123");
    expect(signUpButton()).toBeEnabled();
    expect(screen.queryByText("Passwords don't match")).not.toBeInTheDocument();
    await user.click(signUpButton());

    expect(signUp).toHaveBeenCalledWith("new@example.com", "secret123");
  });

  test("mismatched passwords disable Sign up and show the message under the confirm field", async () => {
    const user = userEvent.setup();
    const signUp = renderPage();

    await fill(user, "secret123", "secret12");

    expect(signUpButton()).toBeDisabled();
    const message = screen.getByText("Passwords don't match");
    expect(confirmField()).toHaveAttribute("aria-describedby", message.id);
    expect(confirmField()).toHaveAttribute("aria-invalid", "true");
    await user.click(signUpButton());
    expect(signUp).not.toHaveBeenCalled();
  });

  test("says nothing while the first password is still being typed", async () => {
    const user = userEvent.setup();
    renderPage();

    await fill(user, "secret123");

    expect(signUpButton()).toBeDisabled();
    expect(screen.queryByText("Passwords don't match")).not.toBeInTheDocument();
    expect(confirmField()).not.toHaveAttribute("aria-describedby");
  });

  test("shows the message once the user leaves the confirm field, even empty", async () => {
    const user = userEvent.setup();
    renderPage();
    await fill(user, "secret123");

    fireEvent.blur(confirmField());

    expect(screen.getByText("Passwords don't match")).toBeInTheDocument();
  });

  test.each([
    ["an extra space", "secret123 "],
    ["different capitalization", "Secret123"],
  ])("counts %s as a mismatch", async (_, confirmation) => {
    const user = userEvent.setup();
    renderPage();

    await fill(user, "secret123", confirmation);

    expect(signUpButton()).toBeDisabled();
    expect(screen.getByText("Passwords don't match")).toBeInTheDocument();
  });

  test("fixing the confirmation clears the message and enables Sign up", async () => {
    const user = userEvent.setup();
    renderPage();
    await fill(user, "secret123", "secret12");

    await user.type(confirmField(), "3");

    expect(screen.queryByText("Passwords don't match")).not.toBeInTheDocument();
    expect(signUpButton()).toBeEnabled();
  });

  describe("the request to /auth/signup", () => {
    afterEach(() => vi.unstubAllGlobals());

    test("contains only the email and the password, never the confirmation", async () => {
      // The real service, with fetch faked: what actually goes over the wire.
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
        ok: true, status: 200, json: () => Promise.resolve({ user: {} }),
      }));
      const user = userEvent.setup();
      render(<SignUpPage onSignedIn={vi.fn()} onSwitchToSignIn={vi.fn()} />);

      await fill(user, "secret123", "secret123");
      await user.click(signUpButton());

      const [url, options] = fetch.mock.calls.find(([u]) => u.endsWith("/auth/signup"));
      expect(url).toMatch(/\/auth\/signup$/);
      expect(JSON.parse(options.body)).toEqual({ email: "new@example.com", password: "secret123" });
    });
  });
});
