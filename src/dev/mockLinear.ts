const TEAM = { id: "team_acme", key: "ACME", name: "Acme" };

const IN_REVIEW = { id: "state_review", name: "In Review", type: "started", color: "#f2c94c" };
const IN_PROGRESS = { id: "state_progress", name: "In Progress", type: "started", color: "#5e6ad2" };
const TODO = { id: "state_todo", name: "Todo", type: "unstarted", color: "#bec2c8" };

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function isoDaysFromNow(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

export function mockLinear(query: string, variables: Record<string, unknown>): unknown {
  if (query.includes("query ActiveCycle")) return activeCycle(variables);
  if (query.includes("query OpenIssues")) return openIssues();
  if (query.includes("query Viewer")) return viewer();
  console.info("[mock-session] unhandled Linear query", query.slice(0, 120));
  return { data: {} };
}

function viewer(): unknown {
  return {
    data: {
      viewer: {
        id: "user_ada",
        name: "Ada Lovelace",
        email: "ada@acme.test",
        teams: { nodes: [TEAM] },
      },
    },
  };
}

function activeCycle(variables: Record<string, unknown>): unknown {
  const teamId = String(variables.teamId ?? "");
  if (teamId && teamId !== TEAM.id) {
    return { data: { team: { activeCycle: null } } };
  }
  return {
    data: {
      team: {
        activeCycle: {
          id: "cycle_24",
          number: 24,
          name: "Checkout",
          startsAt: isoDaysAgo(8),
          endsAt: isoDaysFromNow(6),
          progress: 0.42,
          scopeHistory: [8, 10, 11],
          completedScopeHistory: [1, 3, 4],
        },
      },
    },
  };
}

function openIssues(): unknown {
  const cycle = { id: "cycle_24", number: 24 };
  return {
    data: {
      issues: {
        nodes: [
          {
            id: "issue_12",
            identifier: "ACME-12",
            title: "Fix auth token refresh",
            url: "https://linear.app/acme/issue/ACME-12",
            priority: 2,
            updatedAt: isoDaysAgo(0),
            state: IN_REVIEW,
            cycle,
          },
          {
            id: "issue_18",
            identifier: "ACME-18",
            title: "Add rate limiting middleware",
            url: "https://linear.app/acme/issue/ACME-18",
            priority: 2,
            updatedAt: isoDaysAgo(1),
            state: IN_PROGRESS,
            cycle,
          },
          {
            id: "issue_31",
            identifier: "ACME-31",
            title: "Tax rounding",
            url: "https://linear.app/acme/issue/ACME-31",
            priority: 3,
            updatedAt: isoDaysAgo(1),
            state: TODO,
            cycle,
          },
          {
            id: "issue_44",
            identifier: "ACME-44",
            title: "Document webhook retries",
            url: "https://linear.app/acme/issue/ACME-44",
            priority: 4,
            updatedAt: isoDaysAgo(2),
            state: TODO,
            cycle: null,
          },
        ],
      },
    },
  };
}
