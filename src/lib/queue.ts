import { isCiFailed, type QueuePullRequest, type TodayBucket, type TodayResult } from "./github";
import type { LinearIssue } from "./linear";

export type QueueSectionId = "turn" | "returned" | "red" | "maintain" | "bots";

export interface TicketChip {
  identifier: string;
  stateName: string;
  url: string;
  mismatch: string | null;
}

export interface QueueItem {
  pr: QueuePullRequest;
  blocker: string;
  ageLabel: string;
  lane: string;
  ticket: TicketChip | null;
}

export interface QueueSection {
  id: QueueSectionId;
  title: string;
  hint: string;
  items: QueueItem[];
  /** Rows returned for the search that feeds this section. */
  fetched: number;
  /** Search hits, which can be larger than the page we fetched. */
  total: number;
  truncated: boolean;
}

const LANE_ORDER = ["First-time", "Contributor", "Collaborator", "Member", "Owner"];

export function prKey(pr: QueuePullRequest): string {
  return `${pr.repoNameWithOwner}#${pr.number}`;
}

export function isBotAuthor(pr: QueuePullRequest): boolean {
  if (pr.authorType === "Bot") return true;
  const login = pr.authorLogin ?? "";
  return /\[bot\]$/i.test(login) || /^(dependabot|renovate)/i.test(login);
}

export function laneLabel(association: string): string {
  switch (association) {
    case "FIRST_TIME_CONTRIBUTOR":
      return "First-time";
    case "CONTRIBUTOR":
    case "NONE":
    case "MANNEQUIN":
      return "Contributor";
    case "COLLABORATOR":
      return "Collaborator";
    case "MEMBER":
      return "Member";
    case "OWNER":
      return "Owner";
    default:
      return "Contributor";
  }
}

export function waitingLabel(sinceIso: string | null, now = Date.now()): string {
  if (!sinceIso) return "Waiting";
  const hours = Math.max(0, Math.floor((now - new Date(sinceIso).getTime()) / 3_600_000));
  if (hours < 48) return `${hours}h waiting`;
  return `${Math.floor(hours / 24)}d waiting`;
}

export interface BlockerSource {
  isDraft: boolean;
  ciState: QueuePullRequest["ciState"];
  failingCheck: string | null;
  reviewDecision: QueuePullRequest["reviewDecision"];
  changeRequesters: string[];
  unresolvedCount: number;
  mergeStateStatus: string | null;
}

export function blockerPhrase(pr: BlockerSource): string {
  const parts: string[] = [];
  if (isCiFailed(pr.ciState)) {
    parts.push(pr.failingCheck ? `CI failed: ${pr.failingCheck}` : "CI failed");
  }
  const changesRequested =
    pr.reviewDecision === "CHANGES_REQUESTED" || pr.changeRequesters.length > 0;
  if (changesRequested) {
    const who = pr.changeRequesters[0];
    parts.push(who ? `Changes requested by @${who}` : "Changes requested");
  }
  if (pr.mergeStateStatus === "DIRTY") parts.push("Merge conflict");
  if (pr.mergeStateStatus === "BEHIND") parts.push("Behind base");
  if (pr.unresolvedCount > 0) {
    parts.push(`${pr.unresolvedCount} unresolved`);
  }
  if (parts.length > 0) return parts.slice(0, 2).join(" · ");
  if (pr.isDraft) return "Draft";
  return "";
}

export function ticketForTitle(
  title: string,
  reviewDecision: QueuePullRequest["reviewDecision"],
  issues: LinearIssue[],
): TicketChip | null {
  const ids = title.match(/[A-Z]+-\d+/g);
  if (!ids) return null;
  for (const identifier of ids) {
    const issue = issues.find((candidate) => candidate.identifier === identifier);
    if (!issue) continue;
    const unstarted =
      issue.state.type === "unstarted" ||
      issue.state.type === "backlog" ||
      issue.state.type === "triage";
    const mismatch =
      reviewDecision === "APPROVED" && unstarted
        ? `Approved, ticket still ${issue.state.name}`
        : null;
    return {
      identifier: issue.identifier,
      stateName: issue.state.name,
      url: issue.url,
      mismatch,
    };
  }
  return null;
}

function itemFor(pr: QueuePullRequest, issues: LinearIssue[], now: number, lane = ""): QueueItem {
  const ticket = ticketForTitle(pr.title, pr.reviewDecision, issues);
  const blocker =
    [ticket?.mismatch, blockerPhrase(pr)].filter((part): part is string => Boolean(part)).join(" · ") ||
    "Review requested";
  const ageLabel = pr.blockingSinceAt
    ? waitingLabel(pr.blockingSinceAt, now)
    : waitingLabel(pr.updatedAt, now).replace(/ waiting$/, " old");
  return { pr, blocker, ageLabel, lane, ticket };
}

function truncated(bucket: TodayBucket): boolean {
  return bucket.issueCount > bucket.nodes.length;
}

export function classifyToday(
  result: TodayResult,
  options: {
    now?: number;
    issues?: LinearIssue[];
    snoozed?: (pr: QueuePullRequest) => boolean;
  } = {},
): QueueSection[] {
  const now = options.now ?? Date.now();
  const issues = options.issues ?? [];
  const snoozed = options.snoozed ?? (() => false);
  const placed = new Set<string>();

  const turn: QueueItem[] = [];
  for (const pr of result.review.nodes) {
    if (snoozed(pr)) continue;
    placed.add(prKey(pr));
    turn.push(itemFor(pr, issues, now));
  }
  turn.sort((a, b) => {
    const aSince = a.pr.blockingSinceAt ?? a.pr.createdAt;
    const bSince = b.pr.blockingSinceAt ?? b.pr.createdAt;
    return aSince < bSince ? -1 : aSince > bSince ? 1 : 0;
  });

  const returned: QueueItem[] = [];
  const red: QueueItem[] = [];
  for (const pr of result.authored.nodes) {
    if (snoozed(pr) || placed.has(prKey(pr))) continue;
    const ticket = ticketForTitle(pr.title, pr.reviewDecision, issues);
    const needsAuthor =
      pr.reviewDecision === "CHANGES_REQUESTED" ||
      pr.changeRequesters.length > 0 ||
      pr.unresolvedCount > 0 ||
      Boolean(ticket?.mismatch);
    if (needsAuthor) {
      placed.add(prKey(pr));
      returned.push(itemFor(pr, issues, now));
      continue;
    }
    if (isCiFailed(pr.ciState)) {
      placed.add(prKey(pr));
      red.push(itemFor(pr, issues, now));
    }
  }

  const maintain: QueueItem[] = [];
  const bots: QueueItem[] = [];
  for (const pr of result.owned.nodes) {
    if (isBotAuthor(pr)) {
      bots.push(itemFor(pr, issues, now));
      continue;
    }
    if (snoozed(pr) || placed.has(prKey(pr))) continue;
    const lane = laneLabel(pr.authorAssociation);
    const item = itemFor(pr, issues, now, lane);
    if (!blockerPhrase(pr)) item.blocker = lane === "First-time" ? "No reviewer yet" : "Open";
    maintain.push(item);
  }
  maintain.sort((a, b) => {
    const laneDelta = LANE_ORDER.indexOf(a.lane) - LANE_ORDER.indexOf(b.lane);
    if (laneDelta !== 0) return laneDelta;
    return a.pr.updatedAt < b.pr.updatedAt ? 1 : -1;
  });

  const sections: QueueSection[] = [
    {
      id: "turn",
      title: "Your turn",
      hint: "Oldest review request first",
      items: turn,
      fetched: result.review.nodes.length,
      total: result.review.issueCount,
      truncated: truncated(result.review),
    },
    {
      id: "returned",
      title: "Returned to you",
      hint: "Changes, unresolved threads, or a ticket that disagrees",
      items: returned,
      fetched: result.authored.nodes.length,
      total: result.authored.issueCount,
      truncated: truncated(result.authored),
    },
    {
      id: "red",
      title: "Red on your pull requests",
      hint: "Failing check, then the log on GitHub",
      items: red,
      fetched: result.authored.nodes.length,
      total: result.authored.issueCount,
      truncated: truncated(result.authored),
    },
    {
      id: "maintain",
      title: "On repositories you own",
      hint: "Open pull requests that never requested you",
      items: maintain,
      fetched: result.owned.nodes.length,
      total: result.owned.issueCount,
      truncated: truncated(result.owned),
    },
    {
      id: "bots",
      title: "Bots",
      hint: "Dependabot, Renovate, and other app authors",
      items: bots,
      fetched: bots.length,
      total: bots.length,
      truncated: false,
    },
  ];
  return sections.filter((section) => section.items.length > 0);
}
