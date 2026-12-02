import { MOCK_USER } from "./mockUser";

interface ReviewSpec {
  author: string;
  state: "APPROVED" | "CHANGES_REQUESTED" | "COMMENTED";
  daysAgo: number;
}

interface RequestSpec {
  login?: string;
  team?: string;
  slug?: string;
  daysAgo: number;
}

interface PrSpec {
  number: number;
  title: string;
  author: string;
  repo: string;
  head: string;
  isDraft?: boolean;
  createdDaysAgo: number;
  updatedDaysAgo: number;
  mergedDaysAgo?: number;
  closedDaysAgo?: number;
  ci: "SUCCESS" | "FAILURE" | "PENDING" | null;
  reviewDecision: "APPROVED" | "CHANGES_REQUESTED" | "REVIEW_REQUIRED" | null;
  issueComments?: number;
  thread?: { path: string; author: string; body: string; daysAgo: number };
  reviews?: ReviewSpec[];
  requests?: RequestSpec[];
  bot?: boolean;
  association?: string;
  failingCheck?: string;
  mergeState?: string;
}

const VIEWER = {
  login: MOCK_USER.login,
  name: MOCK_USER.name,
  avatarUrl: MOCK_USER.avatarUrl,
};

const OPEN: PrSpec[] = [
  {
    number: 482,
    title: "Fix auth token refresh ACME-12",
    author: "ada",
    repo: "acme/widget",
    head: "fix/auth-refresh",
    createdDaysAgo: 2,
    updatedDaysAgo: 0,
    ci: "SUCCESS",
    reviewDecision: "APPROVED",
    issueComments: 3,
    thread: {
      path: "src/auth/refresh.ts",
      author: "grace",
      body: "Can we retry once on 401 before rotating the token?",
      daysAgo: 1,
    },
    reviews: [{ author: "grace", state: "APPROVED", daysAgo: 1 }],
  },
  {
    number: 479,
    title: "Add rate limiting middleware ACME-18",
    author: "ada",
    repo: "acme/widget",
    head: "feat/rate-limit",
    createdDaysAgo: 4,
    updatedDaysAgo: 1,
    ci: "FAILURE",
    failingCheck: "rate-limit",
    reviewDecision: "CHANGES_REQUESTED",
    issueComments: 1,
    reviews: [{ author: "linus", state: "CHANGES_REQUESTED", daysAgo: 1 }],
  },
  {
    number: 476,
    title: "Migrate to Postgres 16",
    author: "grace",
    repo: "acme/widget",
    head: "chore/pg16",
    isDraft: true,
    createdDaysAgo: 6,
    updatedDaysAgo: 2,
    ci: "PENDING",
    reviewDecision: "REVIEW_REQUIRED",
  },
  {
    number: 471,
    title: "Bump openssl to 3.3.1",
    author: "linus",
    repo: "acme/widget",
    head: "chore/openssl",
    createdDaysAgo: 12,
    updatedDaysAgo: 8,
    ci: "SUCCESS",
    reviewDecision: "REVIEW_REQUIRED",
    requests: [{ login: "ada", daysAgo: 3 }],
  },
  {
    number: 88,
    title: "Invoice webhook retries ACME-30",
    author: "ada",
    repo: "acme/billing",
    head: "fix/invoice-webhook",
    createdDaysAgo: 3,
    updatedDaysAgo: 1,
    ci: "SUCCESS",
    reviewDecision: "REVIEW_REQUIRED",
    issueComments: 2,
  },
  {
    number: 91,
    title: "Tax rounding ACME-31",
    author: "ken",
    repo: "acme/billing",
    head: "fix/tax-rounding",
    createdDaysAgo: 5,
    updatedDaysAgo: 1,
    ci: "PENDING",
    reviewDecision: "REVIEW_REQUIRED",
    requests: [{ login: "ada", daysAgo: 2 }],
  },
  {
    number: 90,
    title: "Settle refunds ACME-44",
    author: "ada",
    repo: "acme/billing",
    head: "fix/refunds",
    createdDaysAgo: 1,
    updatedDaysAgo: 0,
    ci: "FAILURE",
    failingCheck: "refund-test",
    reviewDecision: "REVIEW_REQUIRED",
  },
  {
    number: 12,
    title: "Document the local mock session",
    author: "mina",
    repo: "ada/notes",
    head: "docs/mock",
    createdDaysAgo: 1,
    updatedDaysAgo: 0,
    ci: "SUCCESS",
    reviewDecision: "REVIEW_REQUIRED",
    association: "FIRST_TIME_CONTRIBUTOR",
  },
  {
    number: 9,
    title: "Fix the notes index",
    author: "grace",
    repo: "ada/notes",
    head: "fix/index",
    createdDaysAgo: 9,
    updatedDaysAgo: 6,
    ci: "SUCCESS",
    reviewDecision: "REVIEW_REQUIRED",
    association: "COLLABORATOR",
    mergeState: "BEHIND",
  },
  {
    number: 4,
    title: "Bump vite from 8.0.1 to 8.0.12",
    author: "dependabot[bot]",
    repo: "ada/notes",
    head: "dependabot/npm/vite",
    createdDaysAgo: 2,
    updatedDaysAgo: 2,
    ci: "SUCCESS",
    reviewDecision: null,
    bot: true,
    association: "CONTRIBUTOR",
  },
];

const HISTORY: PrSpec[] = [
  ...OPEN.filter((pr) => pr.author === "ada"),
  {
    number: 460,
    title: "Cache viewer login",
    author: "ada",
    repo: "acme/widget",
    head: "feat/viewer-cache",
    createdDaysAgo: 10,
    updatedDaysAgo: 6,
    mergedDaysAgo: 6,
    closedDaysAgo: 6,
    ci: "SUCCESS",
    reviewDecision: "APPROVED",
    reviews: [{ author: "grace", state: "APPROVED", daysAgo: 7 }],
  },
  {
    number: 451,
    title: "Tighten review polling",
    author: "ada",
    repo: "acme/widget",
    head: "fix/poll-interval",
    createdDaysAgo: 20,
    updatedDaysAgo: 16,
    mergedDaysAgo: 16,
    closedDaysAgo: 16,
    ci: "SUCCESS",
    reviewDecision: "APPROVED",
    reviews: [{ author: "linus", state: "APPROVED", daysAgo: 17 }],
  },
  {
    number: 440,
    title: "Split insights queries",
    author: "ada",
    repo: "acme/widget",
    head: "refactor/insights",
    createdDaysAgo: 50,
    updatedDaysAgo: 45,
    mergedDaysAgo: 45,
    closedDaysAgo: 45,
    ci: "FAILURE",
    reviewDecision: "APPROVED",
    reviews: [{ author: "grace", state: "APPROVED", daysAgo: 46 }],
  },
  {
    number: 430,
    title: "Add commit cadence chart",
    author: "ada",
    repo: "acme/widget",
    head: "feat/cadence",
    createdDaysAgo: 55,
    updatedDaysAgo: 50,
    mergedDaysAgo: 50,
    closedDaysAgo: 50,
    ci: "SUCCESS",
    reviewDecision: "APPROVED",
    reviews: [{ author: "linus", state: "APPROVED", daysAgo: 51 }],
  },
  {
    number: 77,
    title: "Retry failed charges",
    author: "ada",
    repo: "acme/billing",
    head: "feat/charge-retry",
    createdDaysAgo: 8,
    updatedDaysAgo: 4,
    mergedDaysAgo: 4,
    closedDaysAgo: 4,
    ci: "SUCCESS",
    reviewDecision: "APPROVED",
    reviews: [{ author: "ken", state: "APPROVED", daysAgo: 5 }],
  },
];

export function mockGithub(query: string, variables: Record<string, unknown>): unknown {
  if (query.includes("query InsightsPRs")) return insightsResponse(variables);
  if (query.includes("query RepoStats")) return repoStatsResponse(variables);
  if (query.includes("query Hist")) return historyResponse(variables);
  if (query.includes("query Turnaround")) return turnaroundResponse(variables);
  if (query.includes("query AwaitingReview")) return searchBucket(String(variables.searchQ ?? ""));
  if (query.includes("query Today")) return todayResponse(variables);
  if (query.includes("query InvolvedPRs")) return involvedResponse();
  if (query.includes("viewer { id login }")) {
    return { data: { viewer: { id: MOCK_USER.id, login: MOCK_USER.login } } };
  }
  if (query.includes("pullRequests(states: OPEN")) return repositoryResponse(variables);
  if (query.includes("viewer { login }")) return { data: { viewer: { login: MOCK_USER.login } } };
  console.info("[mock-session] unhandled GitHub query", query.slice(0, 120));
  return { data: { viewer: VIEWER } };
}

function repositoryResponse(variables: Record<string, unknown>): unknown {
  const owner = String(variables.owner ?? "");
  const name = String(variables.name ?? "");
  const repo = `${owner}/${name}`;
  const nodes = OPEN.filter((pr) => pr.repo === repo).map(toOpenNode);
  return {
    data: {
      viewer: VIEWER,
      repository: {
        createdAt: isoDaysAgo(420),
        pullRequests: { totalCount: nodes.length, nodes },
      },
    },
  };
}

function searchBucket(searchQ: string): unknown {
  const nodes = OPEN.filter((pr) => matchesSearch(pr, searchQ)).map((pr) => ({
    ...toOpenNode(pr),
    repository: { nameWithOwner: pr.repo },
  }));
  return { data: { search: { issueCount: nodes.length, nodes } } };
}

function todayResponse(variables: Record<string, unknown>): unknown {
  const bucket = (searchQ: string) => {
    const nodes = OPEN.filter((pr) => matchesSearch(pr, searchQ)).map((pr) => ({
      ...toOpenNode(pr),
      repository: { nameWithOwner: pr.repo },
    }));
    return { issueCount: nodes.length, nodes };
  };
  return {
    data: {
      viewer: VIEWER,
      rateLimit: {
        remaining: 4800,
        resetAt: new Date(Date.now() + 3_600_000).toISOString(),
        cost: 1,
      },
      review: bucket(String(variables.reviewQ ?? "")),
      authored: bucket(String(variables.authoredQ ?? "")),
      owned: bucket(String(variables.ownedQ ?? "")),
    },
  };
}

function matchesSearch(pr: PrSpec, searchQ: string): boolean {
  if (searchQ.includes("is:open") && (pr.closedDaysAgo != null || pr.mergedDaysAgo != null)) return false;
  const repo = searchQ.match(/repo:(\S+)/)?.[1];
  if (repo && pr.repo !== repo) return false;
  const positiveAuthor = searchQ.match(/(?:^|\s)author:(\S+)/)?.[1];
  if (positiveAuthor && pr.author !== (positiveAuthor === "@me" ? MOCK_USER.login : positiveAuthor)) return false;
  const negatedAuthor = searchQ.match(/-author:(\S+)/)?.[1];
  if (negatedAuthor && pr.author === (negatedAuthor === "@me" ? MOCK_USER.login : negatedAuthor)) return false;
  const requested = searchQ.match(/review-requested:(\S+)/)?.[1];
  if (requested) {
    const login = requested === "@me" ? MOCK_USER.login : requested;
    if (!pr.requests?.some((request) => request.login === login)) return false;
  }
  const owner = searchQ.match(/(?:^|\s)user:(\S+)/)?.[1];
  if (owner && pr.repo.split("/")[0] !== (owner === "@me" ? MOCK_USER.login : owner)) return false;
  return true;
}

function involvedResponse(): unknown {
  return {
    data: {
      viewer: VIEWER,
      search: {
        issueCount: OPEN.length,
        nodes: OPEN.map((pr) => ({ ...toOpenNode(pr), repository: { nameWithOwner: pr.repo } })),
      },
    },
  };
}

function insightsResponse(variables: Record<string, unknown>): unknown {
  const searchQ = String(variables.searchQ ?? "");
  const repo = searchQ.match(/repo:([^\s]+)/)?.[1] ?? "";
  const created = parseRange(searchQ, "created");
  const merged = parseRange(searchQ, "merged");
  const nodes = HISTORY.filter((pr) => pr.repo === repo && pr.author === MOCK_USER.login)
    .filter((pr) => {
      if (created) return inRange(isoDaysAgo(pr.createdDaysAgo), created);
      if (merged) return pr.mergedDaysAgo != null && inRange(isoDaysAgo(pr.mergedDaysAgo), merged);
      return true;
    })
    .map(toInsightsNode);
  return {
    data: {
      search: {
        issueCount: nodes.length,
        pageInfo: { endCursor: null, hasNextPage: false },
        nodes,
      },
    },
  };
}

function repoStatsResponse(variables: Record<string, unknown>): unknown {
  const openQ = String(variables.openQ ?? "");
  const repo = openQ.match(/repo:([^\s]+)/)?.[1] ?? "";
  const open = OPEN.filter((pr) => pr.repo === repo);
  const oldest = open.reduce<PrSpec | null>(
    (acc, pr) => (!acc || pr.createdDaysAgo > acc.createdDaysAgo ? pr : acc),
    null,
  );
  const stale = open.filter((pr) => !pr.isDraft && pr.updatedDaysAgo >= 7);
  return {
    data: {
      open: { issueCount: open.length },
      oldest: { nodes: oldest ? [{ createdAt: isoDaysAgo(oldest.createdDaysAgo) }] : [] },
      stale: { issueCount: stale.length },
    },
  };
}

function historyResponse(variables: Record<string, unknown>): unknown {
  const owner = String(variables.owner ?? "");
  const name = String(variables.name ?? "");
  const authorFiltered = variables.author != null;
  const since = typeof variables.since === "string" ? variables.since : isoDaysAgo(365);
  const nodes = commitNodes(`${owner}/${name}`, since, authorFiltered);
  return {
    data: {
      repository: {
        defaultBranchRef: {
          target: {
            history: {
              pageInfo: { endCursor: null, hasNextPage: false },
              nodes,
            },
          },
        },
      },
    },
  };
}

function turnaroundResponse(variables: Record<string, unknown>): unknown {
  const searchQ = String(variables.searchQ ?? "");
  const repo = searchQ.match(/repo:([^\s]+)/)?.[1] ?? "";
  const nodes = HISTORY.filter((pr) => pr.repo === repo && pr.closedDaysAgo != null).map((pr) => {
    const requestedAt = isoDaysAgo((pr.closedDaysAgo ?? 1) + 2);
    const submittedAt = isoDaysAgo(pr.closedDaysAgo ?? 1);
    const reviewer = pr.reviews?.[0]?.author ?? "grace";
    return {
      number: pr.number,
      createdAt: isoDaysAgo(pr.createdDaysAgo),
      closedAt: isoDaysAgo(pr.closedDaysAgo ?? 1),
      mergedAt: pr.mergedDaysAgo != null ? isoDaysAgo(pr.mergedDaysAgo) : null,
      author: { login: pr.author },
      timelineItems: {
        nodes: [
          {
            __typename: "ReviewRequestedEvent",
            createdAt: requestedAt,
            requestedReviewer: { login: reviewer },
          },
          {
            __typename: "PullRequestReview",
            submittedAt,
            author: { login: reviewer },
            state: "APPROVED",
          },
        ],
      },
    };
  });
  return { data: { search: { nodes } } };
}

function toOpenNode(pr: PrSpec): Record<string, unknown> {
  return {
    number: pr.number,
    title: pr.title,
    url: `https://github.com/${pr.repo}/pull/${pr.number}`,
    isDraft: Boolean(pr.isDraft),
    updatedAt: isoDaysAgo(pr.updatedDaysAgo),
    createdAt: isoDaysAgo(pr.createdDaysAgo),
    author: { __typename: pr.bot ? "Bot" : "User", login: pr.author },
    authorAssociation:
      pr.association ?? (pr.author === "ada" ? "OWNER" : pr.bot ? "CONTRIBUTOR" : "MEMBER"),
    mergeStateStatus: pr.mergeState ?? "CLEAN",
    headRefName: pr.head,
    baseRefName: "main",
    comments: { totalCount: pr.issueComments ?? 0 },
    reviewThreads: {
      nodes: pr.thread
        ? [
            {
              isResolved: false,
              path: pr.thread.path,
              comments: {
                totalCount: 1,
                nodes: [
                  {
                    body: pr.thread.body,
                    url: `https://github.com/${pr.repo}/pull/${pr.number}#discussion`,
                    createdAt: isoDaysAgo(pr.thread.daysAgo),
                    author: { login: pr.thread.author },
                  },
                ],
              },
            },
          ]
        : [],
    },
    reviewDecision: pr.reviewDecision,
    reviews: {
      nodes: (pr.reviews ?? []).map((review) => ({
        state: review.state,
        author: { login: review.author },
        submittedAt: isoDaysAgo(review.daysAgo),
      })),
    },
    commits: {
      nodes: [
        {
          commit: {
            statusCheckRollup: pr.ci
              ? {
                  state: pr.ci,
                  contexts: {
                    nodes:
                      pr.ci === "FAILURE"
                        ? [{ name: pr.failingCheck ?? "test", conclusion: "FAILURE" }]
                        : [{ name: "test", conclusion: "SUCCESS" }],
                  },
                }
              : null,
          },
        },
      ],
    },
    reviewRequests: {
      nodes: (pr.requests ?? []).map((request) => ({
        requestedReviewer: request.login
          ? { login: request.login }
          : { name: request.team, slug: request.slug },
      })),
    },
    timelineItems: {
      nodes: (pr.requests ?? []).map((request) => ({
        createdAt: isoDaysAgo(request.daysAgo),
        requestedReviewer: request.login
          ? { login: request.login }
          : { name: request.team, slug: request.slug },
      })),
    },
  };
}

function toInsightsNode(pr: PrSpec): Record<string, unknown> {
  return {
    number: pr.number,
    title: pr.title,
    url: `https://github.com/${pr.repo}/pull/${pr.number}`,
    createdAt: isoDaysAgo(pr.createdDaysAgo),
    mergedAt: pr.mergedDaysAgo != null ? isoDaysAgo(pr.mergedDaysAgo) : null,
    closedAt: pr.closedDaysAgo != null ? isoDaysAgo(pr.closedDaysAgo) : null,
    author: { login: pr.author },
    commits: {
      nodes: pr.ci ? [{ commit: { statusCheckRollup: { state: pr.ci } } }] : [],
    },
    reviews: {
      nodes: (pr.reviews ?? []).map((review) => ({
        author: { login: review.author },
        state: review.state,
      })),
    },
  };
}

function commitNodes(repo: string, sinceIso: string, authorFiltered: boolean): Array<Record<string, unknown>> {
  const authors = authorFiltered ? ["ada"] : ["ada", "ada", "grace"];
  const nodes: Array<Record<string, unknown>> = [];
  const since = new Date(sinceIso).getTime();
  for (let daysAgo = 1; daysAgo <= 28; daysAgo += 1) {
    const committed = new Date(isoDaysAgo(daysAgo, 11 + (daysAgo % 6)));
    if (committed.getTime() < since) continue;
    const login = authors[daysAgo % authors.length];
    nodes.push({
      oid: `${repo.replace("/", "")}${daysAgo}`,
      committedDate: committed.toISOString(),
      additions: 12 + (daysAgo % 9) * 4,
      deletions: daysAgo % 5,
      author: { user: { login } },
    });
  }
  return nodes;
}

function isoDaysAgo(days: number, extraHours = 0): string {
  return new Date(Date.now() - (days * 24 + extraHours) * 3_600_000).toISOString();
}

function parseRange(searchQ: string, kind: "created" | "merged"): { start: string; end: string | null } | null {
  const ranged = searchQ.match(new RegExp(`${kind}:(\\d{4}-\\d{2}-\\d{2})\\.\\.(\\d{4}-\\d{2}-\\d{2})`));
  if (ranged) return { start: ranged[1], end: ranged[2] };
  const open = searchQ.match(new RegExp(`${kind}:>=(\\d{4}-\\d{2}-\\d{2})`));
  if (open) return { start: open[1], end: null };
  return null;
}

function inRange(iso: string, range: { start: string; end: string | null }): boolean {
  const day = iso.slice(0, 10);
  if (day < range.start) return false;
  if (range.end && day > range.end) return false;
  return true;
}
