export interface Settings {
  token: string;
  /** How `token` was obtained. Absent on settings saved before PAT support. */
  authMethod?: "oauth" | "pat";
  owner: string;
  repo: string;
  intervalSec: number;
  linearApiKey?: string;
  linearTeamId?: string;
  hideBots?: boolean;
  lastRepo?: { owner: string; repo: string };
}

const KEY = "pr-dashboard.settings";
const SEEN_KEY = "pr-dashboard.seen";

const DEFAULT: Settings = {
  token: "",
  owner: "",
  repo: "",
  intervalSec: 60,
  hideBots: true,
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT;
    return { ...DEFAULT, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    return DEFAULT;
  }
}

export function saveSettings(s: Settings): void {
  localStorage.setItem(KEY, JSON.stringify(s));
}

import type { CiState } from "./github";

export interface SeenEntry {
  totalComments: number;
  latestReviewSubmittedAt: string | null;
  ciState: CiState | null;
  /** Epoch ms. Wakes at this time, or sooner when the pull request's updatedAt changes. */
  snoozedUntil?: number;
  /** updatedAt captured when the snooze was set. */
  snoozedUpdatedAt?: string;
}

/** Keys are `owner/repo#number`. Legacy saves used the pull request number alone. */
export type SeenMap = Record<string, SeenEntry>;

export const SNOOZE_MS = 4 * 60 * 60 * 1000;

export function prSeenKey(owner: string, repo: string, number: number): string {
  return `${owner}/${repo}#${number}`;
}

function normalizeSeenEntry(value: number | SeenEntry): SeenEntry {
  if (typeof value === "number") {
    return { totalComments: value, latestReviewSubmittedAt: null, ciState: null };
  }
  return value;
}

export function loadSeen(): SeenMap {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number | SeenEntry>;
    const out: SeenMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      out[k] = normalizeSeenEntry(v);
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Move number-only keys onto the repo being opened. Two repositories can both
 * have pull request 42, and the old map stored them as one entry.
 */
export function adoptLegacySeen(seen: SeenMap, owner: string, repo: string): SeenMap {
  let changed = false;
  const next: SeenMap = { ...seen };
  for (const [key, entry] of Object.entries(seen)) {
    if (!/^\d+$/.test(key)) continue;
    const dest = prSeenKey(owner, repo, Number(key));
    if (!(dest in next)) next[dest] = entry;
    delete next[key];
    changed = true;
  }
  return changed ? next : seen;
}

export function isSnoozed(entry: SeenEntry | undefined, updatedAt: string, now = Date.now()): boolean {
  if (!entry?.snoozedUntil) return false;
  if (entry.snoozedUpdatedAt && updatedAt !== entry.snoozedUpdatedAt) return false;
  return now < entry.snoozedUntil;
}

const SNOOZE_KEY = "pr-dashboard.snooze";

export type SnoozeMap = Record<string, { until: number; updatedAt: string }>;

export function loadSnoozes(): SnoozeMap {
  try {
    const raw = localStorage.getItem(SNOOZE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as SnoozeMap;
  } catch {
    return {};
  }
}

export function saveSnoozes(snoozes: SnoozeMap): void {
  localStorage.setItem(SNOOZE_KEY, JSON.stringify(snoozes));
}

export function snoozeActive(snoozes: SnoozeMap, key: string, updatedAt: string, now = Date.now()): boolean {
  const entry = snoozes[key];
  if (!entry) return false;
  if (entry.updatedAt !== updatedAt) return false;
  return now < entry.until;
}

export function saveSeen(seen: SeenMap): void {
  localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
}

const SEEN_LINEAR_KEY = "pr-dashboard.seenLinear";

export function loadSeenLinear(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_LINEAR_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(parsed);
  } catch {
    return new Set();
  }
}

export function saveSeenLinear(ids: Set<string>): void {
  localStorage.setItem(SEEN_LINEAR_KEY, JSON.stringify([...ids]));
}

export function loadLastRepo(): { owner: string; repo: string } | null {
  return loadSettings().lastRepo ?? null;
}

export function saveLastRepo(owner: string, repo: string): void {
  const s = loadSettings();
  saveSettings({ ...s, lastRepo: { owner, repo } });
}
