import { afterEach, beforeEach, expect, test, vi } from "vitest";

// Every service module, loaded fresh so it picks up the VITE_API_URL the test sets.
beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: () => Promise.resolve([]) }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function baseUrl(value) {
  vi.stubEnv("VITE_API_URL", value);
  return (await import("./apiBaseUrl")).API_BASE_URL;
}

test("without VITE_API_URL, the backend is the local one", async () => {
  expect(await baseUrl("")).toBe("http://localhost:8080");
});

test("VITE_API_URL is used, without its trailing slash", async () => {
  expect(await baseUrl("https://api.sidelined.example/")).toBe("https://api.sidelined.example");
});

test("every service calls VITE_API_URL", async () => {
  vi.stubEnv("VITE_API_URL", "https://api.sidelined.example");
  const { getPlayers } = await import("./playerService");
  const { getInjuries } = await import("./injuryService");
  const { getWorkload } = await import("./workloadService");
  const { getMyRole, signUp } = await import("./authService");
  const { startGoogleSignIn } = await import("./oauthRedirect");
  const navigate = vi.fn();

  await getPlayers();
  await getInjuries(1);
  await getWorkload(1);
  await getMyRole();
  await signUp("fan@example.com", "secret123");
  startGoogleSignIn(null, navigate);

  expect([...fetch.mock.calls, ...navigate.mock.calls].map(([url]) => url)).toEqual([
    "https://api.sidelined.example/players",
    "https://api.sidelined.example/players/1/injuries",
    "https://api.sidelined.example/players/1/workload",
    "https://api.sidelined.example/me",
    "https://api.sidelined.example/auth/signup",
    "https://api.sidelined.example/auth/google",
  ]);
});
