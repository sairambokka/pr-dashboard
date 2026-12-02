import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchToday, type QueuePullRequest } from "../lib/github";
import { fetchLinearOpenIssues } from "../lib/linear";
import { POLL_LINEAR_MS } from "../lib/constants";
import { classifyToday, prKey, type QueueItem, type QueueSection } from "../lib/queue";
import { hrefFor, navTo } from "../lib/router";
import { loadSnoozes, prSeenKey, saveSnoozes, SNOOZE_MS, snoozeActive, type SnoozeMap } from "../lib/storage";

interface Props {
  token: string;
  viewerLogin: string;
  intervalMs: number;
  hideBots: boolean;
  linearApiKey?: string;
  onSettings: () => void;
  onCheatsheet: () => void;
}

function splitRepo(nameWithOwner: string): [string, string] {
  const slash = nameWithOwner.indexOf("/");
  return [nameWithOwner.slice(0, slash), nameWithOwner.slice(slash + 1)];
}

export function RepoHome({
  token,
  viewerLogin,
  intervalMs,
  hideBots,
  linearApiKey,
  onSettings,
  onCheatsheet,
}: Props): JSX.Element {
  const [snoozes, setSnoozes] = useState<SnoozeMap>(loadSnoozes);
  const [botsOpen, setBotsOpen] = useState(false);
  const [selected, setSelected] = useState(0);

  const today = useQuery({
    queryKey: ["today", viewerLogin],
    queryFn: () => fetchToday(token, viewerLogin),
    refetchInterval: (query) => {
      const remaining = query.state.data?.rateLimit?.remaining;
      if (remaining != null && remaining < 500) return false;
      return intervalMs;
    },
    enabled: Boolean(token && viewerLogin),
  });

  const linear = useQuery({
    queryKey: ["linearIssues"],
    queryFn: () => fetchLinearOpenIssues(linearApiKey ?? ""),
    refetchInterval: POLL_LINEAR_MS,
    enabled: Boolean(linearApiKey),
  });

  const snoozed = useCallback(
    (pr: QueuePullRequest) => {
      const [owner, repo] = splitRepo(pr.repoNameWithOwner);
      return snoozeActive(snoozes, prSeenKey(owner, repo, pr.number), pr.updatedAt);
    },
    [snoozes],
  );

  const sections = useMemo(() => {
    if (!today.data) return [];
    return classifyToday(today.data, {
      issues: linear.data ?? [],
      snoozed,
    });
  }, [today.data, linear.data, snoozed]);

  const rows = useMemo(() => {
    const flat: Array<{ section: QueueSection; item: QueueItem }> = [];
    for (const section of sections) {
      if (section.id === "bots" && hideBots && !botsOpen) continue;
      for (const item of section.items) flat.push({ section, item });
    }
    return flat;
  }, [sections, hideBots, botsOpen]);

  const selectedIndex = Math.min(selected, Math.max(0, rows.length - 1));

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable) return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector(".modal-backdrop")) return;
      if (rows.length === 0 && event.key !== "?" && event.key !== ",") return;

      if (event.key === "r" || event.key === "R") {
        void today.refetch();
        event.preventDefault();
      } else if (event.key === "j" || event.key === "J") {
        setSelected((index) => {
          const current = Math.min(index, Math.max(0, rows.length - 1));
          return Math.min(rows.length - 1, current + 1);
        });
        event.preventDefault();
      } else if (event.key === "k" || event.key === "K") {
        setSelected((index) => {
          const current = Math.min(index, Math.max(0, rows.length - 1));
          return Math.max(0, current - 1);
        });
        event.preventDefault();
      } else if (event.key === "Enter" || event.key === "o" || event.key === "O") {
        const row = rows[selectedIndex];
        if (!row) return;
        window.open(row.item.pr.url, "_blank", "noopener,noreferrer");
        event.preventDefault();
      } else if (event.key === "s" || event.key === "S") {
        const row = rows[selectedIndex];
        if (!row) return;
        snooze(row.item.pr);
        event.preventDefault();
      } else if (event.key === ",") {
        onSettings();
        event.preventDefault();
      } else if (event.key === "?") {
        onCheatsheet();
        event.preventDefault();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [rows, selectedIndex, onSettings, onCheatsheet, today]);

  function snooze(pr: QueuePullRequest) {
    const [owner, repo] = splitRepo(pr.repoNameWithOwner);
    const key = prSeenKey(owner, repo, pr.number);
    setSnoozes((current) => {
      const next: SnoozeMap = {
        ...current,
        [key]: { until: Date.now() + SNOOZE_MS, updatedAt: pr.updatedAt },
      };
      saveSnoozes(next);
      return next;
    });
  }

  if (today.isLoading) {
    return (
      <div className="main">
        <div className="banner banner-info">Loading your queue...</div>
      </div>
    );
  }

  if (today.error) {
    return (
      <div className="main">
        <div className="error">Failed to load PRs: {(today.error as Error).message}</div>
      </div>
    );
  }

  const data = today.data;
  if (!data) {
    return (
      <div className="main">
        <div className="empty">No open pull requests.</div>
      </div>
    );
  }

  const viewer = data.viewer;
  const counts = {
    turn: sections.find((section) => section.id === "turn")?.items.length ?? 0,
    returned: sections.find((section) => section.id === "returned")?.items.length ?? 0,
    red: sections.find((section) => section.id === "red")?.items.length ?? 0,
    maintain: sections.find((section) => section.id === "maintain")?.items.length ?? 0,
  };
  const caps = [
    data.review.issueCount > data.review.nodes.length
      ? `review requests ${data.review.nodes.length} of ${data.review.issueCount}`
      : null,
    data.authored.issueCount > data.authored.nodes.length
      ? `your pull requests ${data.authored.nodes.length} of ${data.authored.issueCount}`
      : null,
    data.owned.issueCount > data.owned.nodes.length
      ? `owned repositories ${data.owned.nodes.length} of ${data.owned.issueCount}`
      : null,
  ].filter((line): line is string => line != null);

  const repoGroups = new Map<string, number>();
  for (const bucket of [data.review, data.authored, data.owned]) {
    for (const pr of bucket.nodes) {
      repoGroups.set(pr.repoNameWithOwner, (repoGroups.get(pr.repoNameWithOwner) ?? 0) + 1);
    }
  }
  const sortedRepos = [...repoGroups.entries()].sort((a, b) => b[1] - a[1]);

  let rowIndex = -1;

  return (
    <div className="main">
      <div className="home-header">
        {viewer.avatarUrl ? (
          <img className="avatar" src={viewer.avatarUrl} alt={viewer.login} style={{ objectFit: "cover" }} />
        ) : (
          <div className="avatar mono">{viewer.login.slice(0, 2).toUpperCase()}</div>
        )}
        <div className="home-welcome">
          <div className="home-welcome-label">Today</div>
          <div className="home-welcome-name">Welcome, {viewer.name ?? viewer.login}</div>
        </div>
      </div>

      <div className="home-stat-strip">
        <Stat label="Your turn" value={counts.turn} accent={counts.turn > 0} />
        <Stat label="Returned" value={counts.returned} accent={counts.returned > 0} />
        <Stat label="Red builds" value={counts.red} accent={counts.red > 0} />
        <Stat label="Your repos" value={counts.maintain} accent={false} />
      </div>

      {data.rateLimit && data.rateLimit.remaining < 500 && (
        <div className="banner banner-info">
          GitHub API budget is low: {data.rateLimit.remaining} points left. Polling is paused. Press R to
          try again.
        </div>
      )}

      {caps.length > 0 && (
        <div className="banner banner-info">Showing a page of search results: {caps.join("; ")}.</div>
      )}

      {sections.length === 0 ? (
        <div className="empty">Nothing is waiting on you.</div>
      ) : (
        sections.map((section) => {
          const collapsed = section.id === "bots" && hideBots && !botsOpen;
          return (
            <div key={section.id} style={{ marginBottom: 32 }}>
              <div className="section-head">
                <div className="section-title">{section.title}</div>
                <div className="section-meta">
                  {collapsed
                    ? `${section.items.length} hidden`
                    : `${section.items.length} PR${section.items.length === 1 ? "" : "s"}`}
                  {section.truncated ? ` · search has ${section.total}` : ""}
                </div>
              </div>
              <div className="pr-panel">
                {collapsed ? (
                  <div className="queue-collapsed">
                    <span>
                      {section.items.length} bot pull request{section.items.length === 1 ? "" : "s"} folded out of
                      the queue.
                    </span>
                    <button className="btn btn-small" onClick={() => setBotsOpen(true)}>
                      Show
                    </button>
                  </div>
                ) : (
                  <ul className="pr-list">
                    {section.items.map((item) => {
                      rowIndex += 1;
                      const index = rowIndex;
                      const [owner, repo] = splitRepo(item.pr.repoNameWithOwner);
                      const isSelected = index === selectedIndex;
                      return (
                        <li
                          key={prKey(item.pr)}
                          className={`home-review-row queue-row${isSelected ? " is-selected" : ""}`}
                        >
                          <div className="home-review-repo">
                            <button
                              className="btn btn-small"
                              onClick={() => navTo(owner, repo, "prs")}
                              title={`Open ${item.pr.repoNameWithOwner}`}
                            >
                              {item.pr.repoNameWithOwner}
                            </button>
                          </div>
                          <div className="pr-content">
                            <div className="pr-title-row">
                              <span className="pr-num mono">#{item.pr.number}</span>
                              <a className="pr-title" href={item.pr.url} target="_blank" rel="noopener noreferrer">
                                {item.pr.title}
                              </a>
                              {item.lane && <span className="label label-muted">{item.lane}</span>}
                              {item.pr.isDraft && <span className="label label-muted">Draft</span>}
                            </div>
                            <div className="queue-line">
                              <span className="queue-age mono">{item.ageLabel}</span>
                              <span className="queue-blocker">{item.blocker}</span>
                              {item.ticket && (
                                <a
                                  className={item.ticket.mismatch ? "queue-ticket is-mismatch" : "queue-ticket"}
                                  href={item.ticket.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  {item.ticket.identifier} · {item.ticket.stateName}
                                </a>
                              )}
                            </div>
                          </div>
                          <div className="home-review-actions">
                            <a className="btn btn-small" href={item.pr.url} target="_blank" rel="noopener noreferrer">
                              Open
                            </a>
                            <button className="btn btn-small btn-ghost" onClick={() => snooze(item.pr)}>
                              Snooze 4h
                            </button>
                            <a
                              className="btn btn-small btn-ghost"
                              href={hrefFor(owner, repo, "prs")}
                              onClick={(event) => {
                                event.preventDefault();
                                navTo(owner, repo, "prs");
                              }}
                            >
                              Repo
                            </a>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          );
        })
      )}

      <div>
        <div className="section-head">
          <div className="section-title">Repositories</div>
          <div className="section-meta">
            {sortedRepos.length} with pull requests in this queue · j/k move · o opens · s snoozes
          </div>
        </div>
        {sortedRepos.length === 0 ? (
          <div className="empty">No open pull requests in the searches above.</div>
        ) : (
          <div className="pr-panel">
            <ul className="pr-list">
              {sortedRepos.map(([repoNameWithOwner, count]) => {
                const [owner, repo] = splitRepo(repoNameWithOwner);
                return (
                  <li key={repoNameWithOwner}>
                    <button className="home-repo-row row" onClick={() => navTo(owner, repo, "prs")}>
                      <span className="home-repo-name pr-title">{repoNameWithOwner}</span>
                      <span className="tab-count mono">{count}</span>
                      <span className="t-dim home-repo-arrow">→</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent: boolean }) {
  return (
    <div className="home-stat">
      <div className="card-label">{label}</div>
      <div className={`card-value mono${accent ? " accent" : ""}`}>{value}</div>
    </div>
  );
}
