const GQL_URL = "https://api.github.com/graphql";

const QUERY = `
query($owner: String!, $name: String!) {
  viewer { login name avatarUrl(size: 88) }
  repository(owner: $owner, name: $name) {
    createdAt
    pullRequests(states: OPEN, first: 100, orderBy: {field: UPDATED_AT, direction: DESC}) {
      totalCount
      nodes {
        number
        title
        url
        isDraft
        updatedAt
        createdAt
        author { login }
        headRefName
        baseRefName
        comments { totalCount }
        reviewThreads(last: 40) {
          nodes {
            isResolved
            path
            comments(last: 5) {
              totalCount
              nodes {
                body
                url
                createdAt
                author { login }
              }
            }
          }
        }
        reviewDecision
        mergeStateStatus
        reviews(last: 30) {
          nodes { state author { login } submittedAt }
        }
        commits(last: 1) {
          nodes {
            commit {
              statusCheckRollup {
                state
                contexts(first: 20) {
                  nodes {
                    ... on CheckRun { name conclusion }
                    ... on StatusContext { context state }
                  }
                }
              }
            }
          }
        }
        reviewRequests(first: 10) {
          nodes {
            requestedReviewer {
              ... on User { login }
              ... on Team { name slug }
            }
          }
        }
        timelineItems(first: 50, itemTypes: [REVIEW_REQUESTED_EVENT]) {
          nodes {
            ... on ReviewRequestedEvent {
              createdAt
              requestedReviewer {
                ... on User { login }
                ... on Team { name slug }
              }
            }
          }
        }
      }
    }
  }
}`;

const AWAITING_QUERY = `
query AwaitingReview($searchQ: String!) {
  search(query: $searchQ, type: ISSUE, first: 50) {
    issueCount
    nodes {
      ... on PullRequest {
        number title url isDraft updatedAt createdAt
        author { login }
        headRefName baseRefName
        comments { totalCount }
        reviewThreads(last: 40) {
          nodes {
            isResolved
            path
            comments(last: 5) {
              totalCount
              nodes {
                body
                url
                createdAt
                author { login }
              }
            }
          }
        }
        reviewDecision
        reviews(last: 30) { nodes { state author { login } submittedAt } }
        commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
        reviewRequests(first: 10) {
          nodes { requestedReviewer { ... on User { login } ... on Team { name slug } } }
        }
        timelineItems(first: 50, itemTypes: [REVIEW_REQUESTED_EVENT]) {
          nodes { ... on ReviewRequestedEvent {
            createdAt
            requestedReviewer { ... on User { login } ... on Team { name slug } }
          } }
        }
      }
    }
  }
}`;

export type ReviewState = "PENDING" | "COMMENTED" | "APPROVED" | "CHANGES_REQUESTED" | "DISMISSED";
export type CiState = "SUCCESS" | "FAILURE" | "PENDING" | "ERROR" | "EXPECTED";

export function isCiFailed(state: CiState | null): boolean {
  return state === "FAILURE" || state === "ERROR";
}

export interface UnresolvedThread {
  path: string;
  comments: Array<{ body: string; url: string; createdAt: string; authorLogin: string | null }>;
}

export interface PRSummary {
  number: number;
  title: string;
  url: string;
  isDraft: boolean;
  updatedAt: string;
  createdAt: string;
  headRefName: string;
  baseRefName: string;
  issueCommentCount: number;
  reviewCommentCount: number;
  totalCommentCount: number;
  reviewDecision: "APPROVED" | "CHANGES_REQUESTED" | "REVIEW_REQUIRED" | null;
  effectiveReview: "APPROVED" | "CHANGES_REQUESTED" | null;
  approvers: string[];
  changeRequesters: string[];
  ciState: CiState | null;
  failingCheck: string | null;
  mergeStateStatus: string | null;
  latestReviewSubmittedAt: string | null;
  reviewRequestedReviewers: Array<{ kind: "user" | "team"; name: string }>;
  reviewRequestedTimes: Array<{ createdAt: string; reviewerLogin: string | null; teamSlug: string | null }>;
  unresolvedThreads: UnresolvedThread[];
}

export interface AwaitingReviewPR extends PRSummary {
  blockingSinceAt: string | null;
  blockingDays: number | null;
  isTeamRequest: boolean; // true when only team-requested; blockingDays may be inaccurate
}

type GqlRequestedReviewer = { login: string } | { name: string; slug: string } | null;

type GqlPRNode = {
  number: number;
  title: string;
  url: string;
  isDraft: boolean;
  updatedAt: string;
  createdAt: string;
  author: { login: string } | null;
  headRefName: string;
  baseRefName: string;
  comments: { totalCount: number };
  reviewThreads: {
    nodes: Array<{
      isResolved: boolean;
      path: string;
      comments: {
        totalCount: number;
        nodes: Array<{
          body: string;
          url: string;
          createdAt: string;
          author: { login: string } | null;
        }>;
      };
    }>;
  };
  reviewDecision: PRSummary["reviewDecision"];
  reviews: {
    nodes: Array<{
      state: ReviewState;
      author: { login: string } | null;
      submittedAt: string | null;
    }>;
  };
  mergeStateStatus?: string | null;
  commits: {
    nodes: Array<{
      commit: {
        statusCheckRollup: {
          state: PRSummary["ciState"];
          contexts?: {
            nodes: Array<{
              name?: string | null;
              conclusion?: string | null;
              context?: string | null;
              state?: string | null;
            } | null>;
          };
        } | null;
      };
    }>;
  };
  reviewRequests: {
    nodes: Array<{
      requestedReviewer: GqlRequestedReviewer;
    }>;
  };
  timelineItems: {
    nodes: Array<{
      createdAt?: string;
      requestedReviewer?: GqlRequestedReviewer;
    }>;
  };
};

interface GqlResp {
  data?: {
    viewer: { login: string; name: string | null; avatarUrl: string };
    repository: {
      createdAt: string;
      pullRequests: {
        totalCount?: number;
        nodes: GqlPRNode[];
      };
    };
  };
  errors?: Array<{ message: string }>;
}

interface GqlAwaitingResp {
  data?: {
    search: {
      issueCount: number;
      nodes: Array<GqlPRNode | Record<string, never>>;
    };
  };
  errors?: Array<{ message: string }>;
}

function parsePullRequestNode(node: GqlPRNode, viewerLogin: string): PRSummary {
  const unresolvedThreads: UnresolvedThread[] = [];
  const reviewCommentCount = node.reviewThreads.nodes.reduce((sum, t) => {
    if (!t.isResolved && t.comments.nodes.length > 0) {
      unresolvedThreads.push({
        path: t.path,
        comments: t.comments.nodes.map((c) => ({
          body: c.body,
          url: c.url,
          createdAt: c.createdAt,
          authorLogin: c.author?.login ?? null,
        })),
      });
    }
    return sum + t.comments.totalCount;
  }, 0);
  const issueCommentCount = node.comments.totalCount;
  const rollup = node.commits.nodes[0]?.commit.statusCheckRollup ?? null;
  const ci = rollup?.state ?? null;
  const failingCheck = failingCheckName(rollup);

  const latestByAuthor = new Map<string, { state: ReviewState; at: string }>();
  let latestReviewSubmittedAt: string | null = null;
  for (const r of node.reviews.nodes) {
    const author = r.author?.login;
    if (!author) continue;
    if (author === viewerLogin) continue;
    if (r.state === "COMMENTED" || r.state === "PENDING") continue;
    const at = r.submittedAt ?? "";
    if (!at) continue;
    if (!latestReviewSubmittedAt || at > latestReviewSubmittedAt) {
      latestReviewSubmittedAt = at;
    }
    const existing = latestByAuthor.get(author);
    if (!existing || at > existing.at) {
      latestByAuthor.set(author, { state: r.state, at });
    }
  }
  const approvers: string[] = [];
  const changeRequesters: string[] = [];
  for (const [author, { state }] of latestByAuthor) {
    if (state === "APPROVED") approvers.push(author);
    else if (state === "CHANGES_REQUESTED") changeRequesters.push(author);
  }
  let effective: PRSummary["effectiveReview"] = null;
  if (node.reviewDecision === "CHANGES_REQUESTED" || changeRequesters.length > 0) {
    effective = "CHANGES_REQUESTED";
  } else if (node.reviewDecision === "APPROVED" || approvers.length > 0) {
    effective = "APPROVED";
  }

  const reviewRequestedReviewers = node.reviewRequests.nodes
    .map((r) => r.requestedReviewer)
    .filter((r): r is NonNullable<typeof r> => r != null)
    .map((r) =>
      "login" in r
        ? { kind: "user" as const, name: r.login }
        : { kind: "team" as const, name: r.name },
    );

  // inline fragment: nodes outside REVIEW_REQUESTED_EVENT come back as empty objects
  const reviewRequestedTimes = node.timelineItems.nodes
    .filter((n): n is Required<typeof n> => "createdAt" in n)
    .map((n) => ({
      createdAt: n.createdAt,
      reviewerLogin:
        n.requestedReviewer != null && "login" in n.requestedReviewer
          ? n.requestedReviewer.login
          : null,
      teamSlug:
        n.requestedReviewer != null && "slug" in n.requestedReviewer
          ? n.requestedReviewer.slug
          : null,
    }));

  return {
    number: node.number,
    title: node.title,
    url: node.url,
    isDraft: node.isDraft,
    updatedAt: node.updatedAt,
    createdAt: node.createdAt,
    headRefName: node.headRefName,
    baseRefName: node.baseRefName,
    issueCommentCount,
    reviewCommentCount,
    totalCommentCount: issueCommentCount + reviewCommentCount,
    reviewDecision: node.reviewDecision,
    effectiveReview: effective,
    approvers,
    changeRequesters,
    ciState: ci,
    failingCheck,
    mergeStateStatus: node.mergeStateStatus ?? null,
    latestReviewSubmittedAt,
    reviewRequestedReviewers,
    reviewRequestedTimes,
    unresolvedThreads,
  };
}

export async function fetchMyPRs(
  token: string,
  owner: string,
  name: string,
): Promise<{
  viewer: { login: string; name: string | null; avatarUrl: string };
  repo: { createdAt: string };
  prs: PRSummary[];
  allPrs: PRSummary[];
  /** Open pull requests in the repo, including ones past the 100-row page. */
  openCount: number;
}> {
  const res = await fetch(GQL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: QUERY, variables: { owner, name } }),
  });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  }
  const json: GqlResp = await res.json();
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join("; "));
  }
  if (!json.data) throw new Error("Empty GraphQL response");

  const viewer = json.data.viewer;
  const login = viewer.login;
  const nodes = json.data.repository.pullRequests.nodes;
  const allPrs: PRSummary[] = [];
  const prs: PRSummary[] = [];
  for (const n of nodes) {
    const parsed = parsePullRequestNode(n, login);
    allPrs.push(parsed);
    if (n.author?.login === login) prs.push(parsed);
  }

  const openCount = json.data.repository.pullRequests.totalCount ?? nodes.length;
  return { viewer, repo: { createdAt: json.data.repository.createdAt }, prs, allPrs, openCount };
}

const FAILED_CHECK_CONCLUSIONS = new Set(["FAILURE", "CANCELLED", "TIMED_OUT", "ACTION_REQUIRED", "ERROR"]);

export function failingCheckName(
  rollup: {
    contexts?: {
      nodes: Array<{
        name?: string | null;
        conclusion?: string | null;
        context?: string | null;
        state?: string | null;
      } | null>;
    };
  } | null,
): string | null {
  for (const ctx of rollup?.contexts?.nodes ?? []) {
    if (!ctx) continue;
    if (ctx.conclusion && FAILED_CHECK_CONCLUSIONS.has(ctx.conclusion)) {
      return ctx.name || "check";
    }
    if ((ctx.state === "FAILURE" || ctx.state === "ERROR") && ctx.context) {
      return ctx.context;
    }
  }
  return null;
}

const TURNAROUND_QUERY = `
query Turnaround($searchQ: String!) {
  search(query: $searchQ, type: ISSUE, first: 50) {
    nodes {
      ... on PullRequest {
        number createdAt closedAt mergedAt
        author { login }
        timelineItems(first: 100, itemTypes: [REVIEW_REQUESTED_EVENT, PULL_REQUEST_REVIEW]) {
          nodes {
            __typename
            ... on ReviewRequestedEvent {
              createdAt
              requestedReviewer { ... on User { login } ... on Team { name slug } }
            }
            ... on PullRequestReview {
              submittedAt
              author { login }
              state
            }
          }
        }
      }
    }
  }
}`;

export interface TurnaroundStat {
  avgDays: number | null;
  sampleSize: number;
}

type GqlTurnaroundTimelineNode =
  | {
      __typename: "ReviewRequestedEvent";
      createdAt: string;
      requestedReviewer: GqlRequestedReviewer;
    }
  | {
      __typename: "PullRequestReview";
      submittedAt: string | null;
      author: { login: string } | null;
      state: ReviewState;
    };

type GqlTurnaroundPRNode = {
  number: number;
  createdAt: string;
  closedAt: string | null;
  mergedAt: string | null;
  author: { login: string } | null;
  timelineItems: { nodes: GqlTurnaroundTimelineNode[] };
};

interface GqlTurnaroundResp {
  data?: {
    search: {
      nodes: Array<GqlTurnaroundPRNode | Record<string, never>>;
    };
  };
  errors?: Array<{ message: string }>;
}

export async function fetchTurnaround(
  token: string,
  owner: string,
  name: string,
): Promise<TurnaroundStat> {
  const iso = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const searchQ = `is:pr is:closed repo:${owner}/${name} closed:>=${iso}`;
  const res = await fetch(GQL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: TURNAROUND_QUERY, variables: { searchQ } }),
  });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  }
  const json: GqlTurnaroundResp = await res.json();
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join("; "));
  }
  if (!json.data) throw new Error("Empty GraphQL response");

  const deltas: number[] = [];

  for (const node of json.data.search.nodes) {
    if (!("number" in node)) continue;
    const pr = node as GqlTurnaroundPRNode;
    const prAuthorLogin = pr.author?.login ?? null;

    const requestEvents: Array<{ createdAt: string; reviewerLogin: string }> = [];
    const reviewEvents: Array<{ submittedAt: string; authorLogin: string }> = [];

    for (const item of pr.timelineItems.nodes) {
      if (item.__typename === "ReviewRequestedEvent") {
        if (item.requestedReviewer != null && "login" in item.requestedReviewer) {
          requestEvents.push({
            createdAt: item.createdAt,
            reviewerLogin: item.requestedReviewer.login,
          });
        }
        // skip team reviewers for this metric
      } else if (item.__typename === "PullRequestReview") {
        const authorLogin = item.author?.login ?? null;
        if (!authorLogin) continue;
        if (!item.submittedAt) continue;
        // exclude self-reviews
        if (authorLogin === prAuthorLogin) continue;
        // only substantive reviews
        if (item.state === "PENDING" || item.state === "COMMENTED") continue;
        reviewEvents.push({ submittedAt: item.submittedAt, authorLogin });
      }
    }

    for (const req of requestEvents) {
      const reqTime = new Date(req.createdAt).getTime();
      // Find earliest subsequent review by a different author (not the requester)
      let earliest: number | null = null;
      for (const rev of reviewEvents) {
        const revTime = new Date(rev.submittedAt).getTime();
        if (revTime < reqTime) continue;
        if (earliest === null || revTime < earliest) {
          earliest = revTime;
        }
      }
      if (earliest !== null) {
        deltas.push((earliest - reqTime) / 86_400_000);
      }
    }
  }

  if (deltas.length === 0) {
    return { avgDays: null, sampleSize: 0 };
  }

  const sum = deltas.reduce((a, b) => a + b, 0);
  const avgDays = Math.round((sum / deltas.length) * 10) / 10;
  return { avgDays, sampleSize: deltas.length };
}

// ── Involved PRs (cross-repo mission-control) ────────────────────────────────

const INVOLVED_QUERY = `
query InvolvedPRs($searchQ: String!) {
  viewer { login name avatarUrl(size: 88) }
  search(query: $searchQ, type: ISSUE, first: 100) {
    issueCount
    nodes {
      ... on PullRequest {
        number title url isDraft updatedAt createdAt
        author { login }
        headRefName baseRefName
        repository { nameWithOwner }
        comments { totalCount }
        reviewThreads(last: 40) {
          nodes {
            isResolved
            path
            comments(last: 5) {
              totalCount
              nodes {
                body
                url
                createdAt
                author { login }
              }
            }
          }
        }
        reviewDecision
        reviews(last: 30) { nodes { state author { login } submittedAt } }
        commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
        reviewRequests(first: 10) {
          nodes { requestedReviewer { ... on User { login } ... on Team { name slug } } }
        }
        timelineItems(first: 50, itemTypes: [REVIEW_REQUESTED_EVENT]) {
          nodes { ... on ReviewRequestedEvent {
            createdAt
            requestedReviewer { ... on User { login } ... on Team { name slug } }
          } }
        }
      }
    }
  }
}`;

type GqlInvolvedPRNode = GqlPRNode & {
  repository: { nameWithOwner: string };
};

interface GqlInvolvedResp {
  data?: {
    viewer: { login: string; name: string | null; avatarUrl: string };
    search: {
      issueCount: number;
      nodes: Array<GqlInvolvedPRNode | Record<string, never>>;
    };
  };
  errors?: Array<{ message: string }>;
}

export interface InvolvedPR extends PRSummary {
  repoNameWithOwner: string;
  reviewRequested: boolean;
}

export interface InvolvedResult {
  viewer: { login: string; name: string | null; avatarUrl: string };
  prs: InvolvedPR[];
}

export async function fetchInvolvedPRs(
  token: string,
  viewerLogin: string,
): Promise<InvolvedResult> {
  const searchQ = `is:open is:pr involves:${viewerLogin}`;
  const res = await fetch(GQL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: INVOLVED_QUERY, variables: { searchQ } }),
  });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  }
  const json: GqlInvolvedResp = await res.json();
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join("; "));
  }
  if (!json.data) throw new Error("Empty GraphQL response");

  const viewer = json.data.viewer;

  const prs: InvolvedPR[] = json.data.search.nodes
    .filter((node): node is GqlInvolvedPRNode => "number" in node)
    .map((node) => {
      const summary = parsePullRequestNode(node, viewerLogin);
      const reviewRequested = summary.reviewRequestedReviewers.some(
        (r) => r.kind === "user" && r.name === viewerLogin,
      );
      return {
        ...summary,
        repoNameWithOwner: node.repository.nameWithOwner,
        reviewRequested,
      };
    });

  return { viewer, prs };
}

// ── Viewer-only fetch (used by App for RepoHome) ─────────────────────────────

const VIEWER_QUERY = `query { viewer { login } }`;

export async function fetchViewerLogin(token: string): Promise<string> {
  const res = await fetch(GQL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: VIEWER_QUERY }),
  });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  }
  const json = (await res.json()) as {
    data?: { viewer: { login: string } };
    errors?: Array<{ message: string }>;
  };
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join("; "));
  }
  return json.data?.viewer.login ?? "";
}

// ── Awaiting review ───────────────────────────────────────────────────────────

export async function fetchAwaitingReview(
  token: string,
  owner: string,
  name: string,
  viewerLogin: string,
): Promise<{ prs: AwaitingReviewPR[]; issueCount: number }> {
  const searchQ = `is:pr is:open review-requested:@me repo:${owner}/${name}`;
  const res = await fetch(GQL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: AWAITING_QUERY, variables: { searchQ } }),
  });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  }
  const json: GqlAwaitingResp = await res.json();
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join("; "));
  }
  if (!json.data) throw new Error("Empty GraphQL response");

  const now = Date.now();

  const prs = json.data.search.nodes
    .filter((node): node is GqlPRNode => "number" in node)
    .map((node) => {
      const summary = parsePullRequestNode(node, viewerLogin);

      // Find the latest review-request event for this viewer (individual, not team)
      const viewerRequestTimes = summary.reviewRequestedTimes
        .filter((t) => t.reviewerLogin === viewerLogin)
        .map((t) => t.createdAt);

      const isTeamRequest =
        viewerRequestTimes.length === 0 &&
        summary.reviewRequestedReviewers.some((r) => r.kind === "team");

      const blockingSinceAt: string | null =
        viewerRequestTimes.length > 0
          ? viewerRequestTimes.reduce((max, t) => (t > max ? t : max))
          : // Team-via-mention review requests aren't captured by individual-login timeline filtering.
            // Falls back to PR createdAt — may overcount blocking days for team-only requests.
            node.createdAt;

      const blockingDays =
        blockingSinceAt !== null
          ? Math.floor((now - new Date(blockingSinceAt).getTime()) / 86_400_000)
          : null;

      return { ...summary, blockingSinceAt, blockingDays, isTeamRequest };
    });
  return { prs, issueCount: json.data.search.issueCount };
}

// ── Today queue ───────────────────────────────────────────────────────────────

export const TODAY_PAGE_SIZE = 30;

const TODAY_QUERY = `
query Today($reviewQ: String!, $authoredQ: String!, $ownedQ: String!) {
  viewer { login name avatarUrl(size: 88) }
  rateLimit { remaining resetAt cost }
  review: search(query: $reviewQ, type: ISSUE, first: ${TODAY_PAGE_SIZE}) {
    issueCount
    nodes { ...TodayPR }
  }
  authored: search(query: $authoredQ, type: ISSUE, first: ${TODAY_PAGE_SIZE}) {
    issueCount
    nodes { ...TodayPR }
  }
  owned: search(query: $ownedQ, type: ISSUE, first: ${TODAY_PAGE_SIZE}) {
    issueCount
    nodes { ...TodayPR }
  }
}

fragment TodayPR on PullRequest {
  number
  title
  url
  isDraft
  updatedAt
  createdAt
  author { __typename login }
  authorAssociation
  repository { nameWithOwner }
  reviewDecision
  mergeStateStatus
  reviewThreads(first: 20) { nodes { isResolved } }
  reviews(last: 10) { nodes { state author { login } submittedAt } }
  commits(last: 1) {
    nodes {
      commit {
        statusCheckRollup {
          state
          contexts(first: 20) {
            nodes {
              ... on CheckRun { name conclusion }
              ... on StatusContext { context state }
            }
          }
        }
      }
    }
  }
  reviewRequests(first: 8) {
    nodes {
      requestedReviewer {
        ... on User { login }
        ... on Team { name slug }
      }
    }
  }
  timelineItems(first: 20, itemTypes: [REVIEW_REQUESTED_EVENT]) {
    nodes {
      ... on ReviewRequestedEvent {
        createdAt
        requestedReviewer {
          ... on User { login }
          ... on Team { name slug }
        }
      }
    }
  }
}`;

export interface QueuePullRequest {
  number: number;
  title: string;
  url: string;
  isDraft: boolean;
  updatedAt: string;
  createdAt: string;
  authorLogin: string | null;
  authorType: string;
  authorAssociation: string;
  repoNameWithOwner: string;
  reviewDecision: PRSummary["reviewDecision"];
  ciState: CiState | null;
  failingCheck: string | null;
  mergeStateStatus: string | null;
  unresolvedCount: number;
  changeRequesters: string[];
  blockingSinceAt: string | null;
}

export interface TodayBucket {
  nodes: QueuePullRequest[];
  issueCount: number;
}

export interface TodayResult {
  viewer: { login: string; name: string | null; avatarUrl: string };
  rateLimit: { remaining: number; resetAt: string; cost: number } | null;
  review: TodayBucket;
  authored: TodayBucket;
  owned: TodayBucket;
}

type GqlTodayPR = {
  number: number;
  title: string;
  url: string;
  isDraft: boolean;
  updatedAt: string;
  createdAt: string;
  author: { __typename?: string; login?: string } | null;
  authorAssociation: string;
  repository: { nameWithOwner: string };
  reviewDecision: PRSummary["reviewDecision"];
  mergeStateStatus: string | null;
  reviewThreads: { nodes: Array<{ isResolved: boolean }> };
  reviews: {
    nodes: Array<{
      state: ReviewState;
      author: { login: string } | null;
      submittedAt: string | null;
    }>;
  };
  commits: GqlPRNode["commits"];
  reviewRequests: GqlPRNode["reviewRequests"];
  timelineItems: GqlPRNode["timelineItems"];
};

interface GqlTodayResp {
  data?: {
    viewer: { login: string; name: string | null; avatarUrl: string };
    rateLimit?: { remaining: number; resetAt: string; cost: number };
    review: { issueCount: number; nodes: Array<GqlTodayPR | Record<string, never>> };
    authored: { issueCount: number; nodes: Array<GqlTodayPR | Record<string, never>> };
    owned: { issueCount: number; nodes: Array<GqlTodayPR | Record<string, never>> };
  };
  errors?: Array<{ message: string }>;
}

function parseQueueNode(node: GqlTodayPR, viewerLogin: string): QueuePullRequest {
  const rollup = node.commits.nodes[0]?.commit.statusCheckRollup ?? null;
  const latestByAuthor = new Map<string, { state: ReviewState; at: string }>();
  for (const review of node.reviews.nodes) {
    const author = review.author?.login;
    if (!author || author === viewerLogin) continue;
    if (review.state === "COMMENTED" || review.state === "PENDING" || !review.submittedAt) continue;
    const existing = latestByAuthor.get(author);
    if (!existing || review.submittedAt > existing.at) {
      latestByAuthor.set(author, { state: review.state, at: review.submittedAt });
    }
  }
  const changeRequesters: string[] = [];
  for (const [author, { state }] of latestByAuthor) {
    if (state === "CHANGES_REQUESTED") changeRequesters.push(author);
  }

  const requestTimes = node.timelineItems.nodes
    .filter((item) => item.createdAt && item.requestedReviewer && "login" in item.requestedReviewer)
    .filter((item) => item.requestedReviewer && "login" in item.requestedReviewer && item.requestedReviewer.login === viewerLogin)
    .map((item) => item.createdAt as string);
  const blockingSinceAt =
    requestTimes.length > 0 ? requestTimes.reduce((max, time) => (time > max ? time : max)) : null;

  return {
    number: node.number,
    title: node.title,
    url: node.url,
    isDraft: node.isDraft,
    updatedAt: node.updatedAt,
    createdAt: node.createdAt,
    authorLogin: node.author?.login ?? null,
    authorType: node.author?.__typename ?? "User",
    authorAssociation: node.authorAssociation,
    repoNameWithOwner: node.repository.nameWithOwner,
    reviewDecision: node.reviewDecision,
    ciState: rollup?.state ?? null,
    failingCheck: failingCheckName(rollup),
    mergeStateStatus: node.mergeStateStatus,
    unresolvedCount: node.reviewThreads.nodes.filter((thread) => !thread.isResolved).length,
    changeRequesters,
    blockingSinceAt,
  };
}

function parseBucket(
  bucket: { issueCount: number; nodes: Array<GqlTodayPR | Record<string, never>> },
  viewerLogin: string,
): TodayBucket {
  return {
    issueCount: bucket.issueCount,
    nodes: bucket.nodes
      .filter((node): node is GqlTodayPR => "number" in node)
      .map((node) => parseQueueNode(node, viewerLogin)),
  };
}

export async function fetchToday(token: string, viewerLogin: string): Promise<TodayResult> {
  const reviewQ = `is:open is:pr review-requested:${viewerLogin}`;
  const authoredQ = `is:open is:pr author:${viewerLogin}`;
  const ownedQ = `is:open is:pr user:${viewerLogin} -author:${viewerLogin}`;
  const res = await fetch(GQL_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: TODAY_QUERY, variables: { reviewQ, authoredQ, ownedQ } }),
  });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  }
  const json: GqlTodayResp = await res.json();
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join("; "));
  }
  if (!json.data) throw new Error("Empty GraphQL response");
  return {
    viewer: json.data.viewer,
    rateLimit: json.data.rateLimit ?? null,
    review: parseBucket(json.data.review, viewerLogin),
    authored: parseBucket(json.data.authored, viewerLogin),
    owned: parseBucket(json.data.owned, viewerLogin),
  };
}
