import { loadSettings, saveSettings, type Settings } from "../lib/storage";
import { mockGithub } from "./mockGithub";
import { mockLinear } from "./mockLinear";
import { MOCK_LINEAR_KEY, MOCK_TOKEN } from "./mockUser";

const FIXTURE_REPO = { owner: "acme", repo: "widget" };

let installed = false;

export function mockSessionEnabled(): boolean {
  return import.meta.env.VITE_MOCK_SESSION === "1";
}

export function mockSettings(base: Settings = loadSettings()): Settings {
  return {
    ...base,
    token: MOCK_TOKEN,
    authMethod: "pat",
    owner: base.owner || FIXTURE_REPO.owner,
    repo: base.repo || FIXTURE_REPO.repo,
    linearApiKey: MOCK_LINEAR_KEY,
    linearTeamId: base.linearTeamId || "team_acme",
    lastRepo: base.lastRepo ?? FIXTURE_REPO,
  };
}

/** Persist the fixture user. Used on boot and when Sign in is clicked. */
export function enterMockSession(): void {
  saveSettings(mockSettings());
}

/**
 * When the dev server is started with VITE_MOCK_SESSION=1, sign in as the
 * fixture user and answer GitHub and Linear GraphQL calls locally.
 * A saved personal access token is left alone so real API calls still work.
 */
export function installMockSession(): void {
  if (!mockSessionEnabled() || installed) return;
  installed = true;

  const current = loadSettings();
  if (!current.token || current.token === MOCK_TOKEN) {
    enterMockSession();
  }

  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = requestUrl(input);
    const auth = authorizationHeader(input, init);
    if (isGithubGraphql(url) && auth === `Bearer ${MOCK_TOKEN}`) {
      const body = await readJsonBody(input, init);
      return json(mockGithub(String(body.query ?? ""), body.variables ?? {}));
    }
    if (isLinearGraphql(url) && auth === MOCK_LINEAR_KEY) {
      const body = await readJsonBody(input, init);
      return json(mockLinear(String(body.query ?? ""), body.variables ?? {}));
    }
    return nativeFetch(input, init);
  };

  if (loadSettings().token === MOCK_TOKEN) mountBanner();
}

function isGithubGraphql(url: string): boolean {
  return url.startsWith("https://api.github.com/graphql");
}

function isLinearGraphql(url: string): boolean {
  return url.startsWith("https://api.linear.app/graphql");
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function authorizationHeader(input: RequestInfo | URL, init?: RequestInit): string {
  const headers = new Headers(init?.headers);
  if (input instanceof Request) {
    input.headers.forEach((value, key) => {
      if (!headers.has(key)) headers.set(key, value);
    });
  }
  return headers.get("Authorization") ?? "";
}

async function readJsonBody(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<{ query?: string; variables?: Record<string, unknown> }> {
  let raw = "";
  if (typeof init?.body === "string") raw = init.body;
  else if (input instanceof Request) raw = await input.clone().text();
  if (!raw) return {};
  try {
    return JSON.parse(raw) as { query?: string; variables?: Record<string, unknown> };
  } catch {
    return {};
  }
}

function json(data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function mountBanner(): void {
  const bar = document.createElement("div");
  bar.id = "mock-session-banner";
  bar.textContent = "Mock mode · GitHub and Linear use local fixtures";
  const style = document.createElement("style");
  style.textContent = `
    #mock-session-banner {
      position: fixed;
      left: 12px;
      bottom: 12px;
      z-index: 30;
      padding: 6px 10px;
      background: #1A1A1A;
      color: #F5F0E0;
      border: 2px solid #000;
      font: 600 11px/1.3 ui-monospace, monospace;
      letter-spacing: 0.04em;
      pointer-events: none;
    }
  `;
  document.head.appendChild(style);
  document.body.appendChild(bar);
}
