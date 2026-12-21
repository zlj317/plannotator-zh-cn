/**
 * The Guides webviews (one bundle, three modes): the "Guided Reviews" home
 * tab, the generating view and the answer tab. (The Guide tab is the guide
 * reader, `src/guides/reader/`.) It draws the state the extension sends and
 * reports clicks by name; it runs no agent code.
 */

import "./style.css";
import { wt } from "./i18n";
import type {
  ActivityRow,
  AnswerViewState,
  GeneratingViewState,
  HomeViewState,
  LinkInfo,
  ToExtension,
  ToWebview,
  ViewState,
} from "../webview-protocol";
import { renderInlineMarkdown, renderMarkdown } from "./markdown";
import { checkMermaid } from "./diagram-loader";
import { h, icon } from "./dom";
import { renderBottlenecks, renderPermissions } from "./approvals";
import { answerFrame } from "./answer-frame";
import { fromWebviewHost } from "./host-messages";

declare function acquireVsCodeApi(): { postMessage(message: unknown): void; getState(): unknown; setState(state: unknown): void };
const vscode = acquireVsCodeApi();
const post = (message: ToExtension) => vscode.postMessage(message);
const command = (name: string, ...args: unknown[]) => post({ type: "command", command: name, args });

const root = document.getElementById("root")!;

let state: ViewState | null = null;
let elapsedTimer: ReturnType<typeof setInterval> | null = null;

window.addEventListener("message", (event: MessageEvent<ToWebview>) => {
  if (!fromWebviewHost(event)) return;
  const msg = event.data;
  if (!msg || typeof msg !== "object") return;
  if (msg.type === "state") {
    state = msg.state;
    render();
  } else if (msg.type === "linkInfo") {
    const pending = linkRequests.get(msg.reqId);
    linkRequests.delete(msg.reqId);
    pending?.(msg.info);
  } else if (msg.type === "checkMermaid") {
    void checkMermaid(msg.source).then((r) => post({ type: "mermaidResult", reqId: msg.reqId, ok: r.ok, message: r.message, line: r.line, ...(r.unavailable && { unavailable: true }) }));
  }
});

function render(): void {
  if (!state) return;
  if (elapsedTimer) {
    clearInterval(elapsedTimer);
    elapsedTimer = null;
  }
  const activityList = root.querySelector(".pn-activity-list");
  const stick = !activityList || activityList.scrollHeight - activityList.scrollTop - activityList.clientHeight < 40;
  const scrollTop = document.scrollingElement?.scrollTop ?? 0;
  root.replaceChildren(
    state.mode === "home" ? renderHome(state)
      : state.mode === "generating" ? renderGenerating(state)
      : renderAnswer(state),
  );
  const list = root.querySelector(".pn-activity-list");
  if (list && stick) list.scrollTop = list.scrollHeight;
  if (document.scrollingElement) document.scrollingElement.scrollTop = scrollTop;
}

// ---------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------

function renderHome(s: HomeViewState): HTMLElement {
  const repoLine = s.repo
    ? h("div", { class: "pn-meta" }, icon("repo"), ` ${s.repo.name}`, h("span", { class: "pn-dot" }, "·"), icon("git-branch"), ` ${s.repo.branch}`, h("span", { class: "pn-dot" }, "·"), s.repo.host)
    : h("div", { class: "pn-meta" }, icon("folder"), wt(" No folder open: guided reviews and pull requests from all your repositories."));
  const banner = h("div", { class: "pn-banner" },
    icon("sparkle", "pn-agent-mark"),
    h("span", {}, wt("New guides use "), h("b", {}, s.defaults.agent), " · ", h("b", {}, s.defaults.model), " · ", h("b", {}, s.defaults.effort), wt(", with your own "), s.defaults.agent, wt(" settings.")),
    h("a", { class: "pn-action", href: "#", onclick: (e) => { e.preventDefault(); command("changeDefaults"); } }, wt("Change defaults")),
  );
  const cards = h("div", { class: "pn-cards" });
  if (s.repo) {
    const pr = s.cards.pr;
    cards.append(
      h("button", { class: `pn-card${pr?.current ? " pn-card-primary" : ""}`, onclick: () => command(pr?.current ? "guideCurrentPR" : "guidePullRequest"), disabled: !pr },
        h("div", { class: "pn-card-title" }, icon("git-pull-request"), wt(" Pull request")),
        h("div", { class: "pn-card-body" }, pr ? (pr.current ? wt("Guide #{number}, the PR for this branch, or pick another open PR.", { number: pr.current.number }) : wt("Guide any open PR in this repo, or paste its link.")) : s.ghNote ?? wt("Needs the GitHub CLI (gh).")),
        pr ? h("div", { class: "pn-card-foot" }, h("span", { class: "pn-chip" }, wt("{n} open", { n: pr.open })), pr.waiting ? h("span", { class: "pn-chip pn-chip-warn" }, wt("{n} waiting on you", { n: pr.waiting })) : null) : null,
      ),
    );
    const local = s.cards.local;
    cards.append(
      h("button", { class: "pn-card", onclick: () => command("guideLocal"), disabled: !local || local.files === 0 },
        h("div", { class: "pn-card-title" }, icon("git-compare"), wt(" Local changes")),
        h("div", { class: "pn-card-body" }, local ? wt("Everything since {base}, uncommitted and untracked files included.", { base: local.baseLabel }) : wt("No changes to guide.")),
        local ? h("div", { class: "pn-card-foot" }, h("span", { class: "pn-add" }, `+${local.additions}`), h("span", { class: "pn-del" }, `−${local.deletions}`), ` ${local.files === 1 ? wt("1 file") : wt("{n} files", { n: local.files })}`) : null,
      ),
    );
  } else {
    cards.append(
      h("button", { class: "pn-card pn-card-primary", onclick: () => command("openFolder") },
        h("div", { class: "pn-card-title" }, icon("folder-opened"), wt(" Open a repository")),
        h("div", { class: "pn-card-body" }, wt("Open a folder that is a git repository to guide its local changes and its pull requests.")),
      ),
      h("button", { class: "pn-card", onclick: () => command("guidePullRequest"), disabled: !!s.ghNote },
        h("div", { class: "pn-card-title" }, icon("git-pull-request"), wt(" Guide a pull request by link")),
        h("div", { class: "pn-card-body" }, s.ghNote ?? wt("Paste any GitHub PR link. Guided Reviews clones the repository into its own storage; nothing of yours is checked out.")),
      ),
    );
  }

  const recent = h("section", { class: "pn-col" },
    h("div", { class: "pn-section-head" }, h("span", {}, s.repo ? wt("Recent guides") : wt("Recent guides, all repositories"))),
    s.recent.length === 0
      ? h("div", { class: "pn-empty" }, s.repo ? wt("No guided reviews for this repo yet. Guided reviews made in Plannotator's web app show here too.") : wt("No guided reviews yet. Guided reviews made in Plannotator's web app show here too."))
      : h("div", { class: "pn-rows" }, ...s.recent.map((r) =>
          h("button", { class: "pn-row", onclick: () => command(r.kind === "draft" ? "resumeDraft" : "openGuide", r.id) },
            h("div", { class: "pn-row-main" }, h("div", { class: "pn-row-title" }, r.title), h("div", { class: "pn-row-sub" }, r.sub, r.note ? h("span", { class: r.warn ? "pn-warn" : "pn-muted" }, ` · ${r.note}`) : null)),
            h("div", { class: "pn-row-mid" }, r.progress ? progress(r.progress.reviewed, r.progress.total) : r.kind === "draft" ? h("span", { class: "pn-pill" }, wt("Resume")) : null),
            h("div", { class: "pn-row-when" }, r.when),
          ),
        )),
  );
  const waiting = h("section", { class: "pn-col" },
    h("div", { class: "pn-section-head" }, h("span", {}, wt("Waiting on you"))),
    s.waiting.length === 0
      ? h("div", { class: "pn-empty" }, s.ghNote ?? wt("No pull requests are waiting on your review."))
      : h("div", { class: "pn-rows" }, ...s.waiting.map((w) =>
          // The row opens the PR's guided review (or starts one); only the small button goes to GitHub.
          h("div", { class: "pn-row pn-row-split" },
            h("button", { class: "pn-row-open", title: w.inThisRepo || !s.repo ? wt("Open its guided review, or start one") : wt("{repo} is not open here: Guided Reviews clones it into its own storage", { repo: w.sub.split(" · ")[0] }), onclick: () => command("openPullRequest", { number: w.number, url: w.url }) },
              h("div", { class: "pn-row-main" }, h("div", { class: "pn-row-title" }, `#${w.number} ${w.title}`), h("div", { class: "pn-row-sub" }, w.sub)),
              h("span", { class: "pn-pill" }, icon("sparkle"), wt(" Guide")),
            ),
            h("button", { class: "pn-btn pn-btn-ghost", title: wt("Open on GitHub"), "aria-label": wt("Open #{number} on GitHub", { number: w.number }), onclick: () => command("openExternal", w.url) }, icon("link-external")),
          ),
        )),
  );
  return h("div", { class: "pn-page pn-home" },
    h("h1", {}, wt("Guided Reviews")),
    repoLine,
    banner,
    ...s.notes.map((n) => h("div", { class: "pn-note" }, icon("info"), ` ${n}`)),
    cards,
    h("div", { class: "pn-two" }, s.repo ? recent : waiting, s.repo ? waiting : recent),
  );
}

function progress(done: number, total: number): HTMLElement {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  if (total > 0 && done === total) return h("span", { class: "pn-ok" }, wt("Reviewed"));
  return h("span", { class: "pn-progress" }, h("span", { class: "pn-bar" }, h("span", { class: "pn-bar-fill", style: `width:${pct}%` })), ` ${wt("{done} of {total}", { done, total })}`);
}

// ---------------------------------------------------------------------------
// Generating
// ---------------------------------------------------------------------------

const CHAPTER_COLORS = ["var(--pn-c1)", "var(--pn-c2)", "var(--pn-c3)", "var(--pn-c4)", "var(--pn-c5)", "var(--pn-c6)"];

function fmtElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function renderGenerating(s: GeneratingViewState): HTMLElement {
  const live = s.status === "starting" || s.status === "running" || s.status === "finishing";
  const elapsed = h("div", { class: "pn-stat-value" }, fmtElapsed((s.endedAt ?? Date.now()) - s.startedAt));
  if (live) elapsedTimer = setInterval(() => (elapsed.textContent = fmtElapsed(Date.now() - s.startedAt)), 1000);
  const actions = live
    ? h("div", { class: "pn-actions" },
        h("button", { class: "pn-btn", onclick: () => command("runInBackground", s.id) }, wt("Run in background")),
        h("button", { class: "pn-btn pn-btn-danger", onclick: () => command("cancel", s.id) }, h("span", { class: "pn-stop" }), wt("Cancel")),
      )
    : s.status === "finished"
      ? h("div", { class: "pn-actions" }, s.savedGuideId ? h("button", { class: "pn-btn pn-btn-primary", onclick: () => command("openGuide", s.savedGuideId) }, wt("Open guide")) : null)
      : h("div", { class: "pn-actions" },
          ...(s.signIn ?? []).map((label, i) => h("button", { class: `pn-btn${i === 0 ? " pn-btn-primary" : ""}`, onclick: () => command("signIn", label) }, s.signIn!.length === 1 ? wt("Sign in") : wt("Sign in: {label}", { label }))),
          h("button", { class: `pn-btn${s.signIn ? "" : " pn-btn-primary"}`, onclick: () => command("resumeDraft", s.id) }, wt("Resume")),
          h("button", { class: "pn-btn", onclick: () => command("saveDraftAsIs", s.id) }, wt("Save as is")),
        );
  const statusLine = s.statusMessage && !live
    ? h("div", { class: `pn-status ${s.status === "failed" ? "pn-status-error" : s.status === "finished" ? "pn-status-ok" : ""}` },
        icon(s.status === "failed" ? "error" : s.status === "finished" ? "pass" : "debug-pause"), " ", s.statusMessage)
    : s.memoryOnly && live
      ? h("div", { class: "pn-status" }, icon("info"), wt(" Guide history is off: this guide and its draft are not saved, only kept until VS Code closes."))
      : null;
  const header = h("div", { class: "pn-gen-head" },
    h("div", { class: `pn-spinner${live ? "" : " pn-spinner-off"}` }),
    h("div", { class: "pn-gen-titles" },
      h("div", { class: "pn-kicker" }, s.kicker),
      h("h1", {}, s.title),
      h("div", { class: "pn-meta" }, s.sub),
    ),
    actions,
  );
  const stats = h("div", { class: "pn-stats" },
    stat(wt("Agent"), h("span", {}, icon("sparkle", "pn-agent-mark"), ` ${s.agent}`)),
    stat(wt("Model · effort"), s.modelEffort),
    stat(wt("Approvals"), s.approvals.auto
      ? h("span", { "data-approvals": "auto" }, icon("unlock"), wt(" Automatic"), s.approvals.mode ? h("span", { class: "pn-muted" }, ` · ${wt("{mode} mode", { mode: s.approvals.mode })}`) : null)
      : h("span", { "data-approvals": "user" }, icon("person"), wt(" You approve"), h("span", { class: "pn-muted" }, wt(" · your settings")))),
    stat(wt("Elapsed"), elapsed),
    stat(wt("Cost"), s.cost ? h("span", {}, h("b", {}, s.cost), h("span", { class: "pn-muted" }, wt(" reported by the agent"))) : h("span", { class: "pn-muted" }, wt("not reported"))),
  );
  const activity = h("section", { class: "pn-panel" },
    h("div", { class: "pn-panel-head" }, h("span", {}, wt("Activity")), h("span", { class: "pn-muted" }, live ? wt("live from the agent") : "")),
    h("div", { class: "pn-activity-list", role: "log", "aria-live": "polite" }, ...s.activity.map(activityRow)),
  );
  const draft = h("section", { class: "pn-panel" },
    h("div", { class: "pn-panel-head" }, h("span", {}, wt("Draft")), h("span", { class: "pn-muted" }, live ? wt("updates as the agent builds it") : s.summary)),
    h("div", { class: "pn-draft" },
      ...(s.chapters.length === 0 ? [h("div", { class: "pn-empty" }, wt("No chapters yet."))] : s.chapters.map((c, i) =>
        h("div", { class: `pn-draft-ch${c.added ? " pn-draft-new" : ""}` },
          h("div", { class: "pn-draft-title" }, h("span", { class: "pn-cdot", style: `background:${CHAPTER_COLORS[i % CHAPTER_COLORS.length]}` }), `${c.n}. ${c.title}`, c.added ? h("span", { class: "pn-tag pn-tag-ok" }, wt("added")) : null),
          c.files.length === 0
            ? h("div", { class: "pn-muted pn-draft-files" }, wt("no files yet"))
            : h("div", { class: "pn-draft-files" }, ...c.files.map((f) =>
                h("span", { class: `pn-file-chip${f.movedFrom ? " pn-file-moved" : ""}`, title: f.path }, f.name, f.movedFrom ? h("span", { class: "pn-moved" }, wt(" moved from {path}", { path: f.movedFrom })) : null))),
        ))),
      s.unplaced.length ? h("div", { class: "pn-draft-foot" }, icon("circle-slash"), ` ${wt("Not in a chapter: {files}", { files: s.unplaced.join(", ") })}`) : null,
      s.left.length
        ? h("div", { class: "pn-draft-foot" }, icon("circle-large-outline"), wt(" Not placed yet: "), h("code", {}, s.left.slice(0, 6).join(", ") + (s.left.length > 6 ? `, +${s.left.length - 6}` : "")))
        : s.chapters.length ? h("div", { class: "pn-draft-foot pn-ok" }, icon("pass"), wt(" Every changed file is accounted for")) : null,
    ),
  );
  return h("div", { class: "pn-page pn-gen" }, header, statusLine, ...renderPermissions(s, command), ...renderBottlenecks(s, command), stats, h("div", { class: "pn-two pn-two-gen" }, activity, draft));
}


function stat(label: string, value: Node | string): HTMLElement {
  return h("div", { class: "pn-stat" }, h("div", { class: "pn-stat-label" }, label), typeof value === "string" ? h("div", { class: "pn-stat-value" }, value) : value);
}

function activityRow(a: ActivityRow): HTMLElement {
  const iconName = a.kind === "message" ? "comment" : a.kind === "builder" ? "book" : a.kind === "plan" ? "checklist" : a.kind === "permission" ? "shield" : a.kind === "error" ? "error" : a.kind === "info" ? "info" : toolIcon(a.title);
  const cls = `pn-act pn-act-${a.kind}${a.isError ? " pn-act-error" : ""}${a.status === "in_progress" || a.status === "pending" ? " pn-act-live" : ""}`;
  const body = h("div", { class: "pn-act-body" });
  if (a.kind === "builder") body.append(h("code", { class: "pn-tool" }, a.title), " ", a.detail ?? "");
  else if (a.kind === "tool") body.append(...toolTitle(a));
  else if (a.kind === "permission") body.append(a.title, a.detail ? h("span", { class: "pn-muted" }, ` · ${a.detail}`) : "");
  else body.append(a.title, a.detail ? h("div", { class: "pn-act-detail" }, a.detail) : "");
  return h("div", { class: cls }, icon(a.isError ? "warning" : iconName, "pn-act-icon"), body, h("span", { class: "pn-act-at" }, a.at));
}

function toolIcon(title: string): string {
  if (/^(Read|View)\b/i.test(title)) return "file";
  if (/^(Run|Ran|Bash|`)/i.test(title)) return "terminal";
  if (/^(Search|Grep|Find)/i.test(title)) return "search";
  return "tools";
}

/** A tool title with its file locations as links. */
function toolTitle(a: ActivityRow): Node[] {
  const out: Node[] = [];
  let title = a.title;
  const loc = a.locations?.[0];
  if (loc && title.includes(loc.path)) {
    const [before, after] = [title.slice(0, title.indexOf(loc.path)), title.slice(title.indexOf(loc.path) + loc.path.length)];
    out.push(document.createTextNode(before), locationLink(loc), document.createTextNode(after));
    return out;
  }
  const runMatch = /^(Ran|Run)\s+`?(.+?)`?$/.exec(title);
  if (runMatch) {
    out.push(document.createTextNode(`${runMatch[1]} `), h("code", { class: "pn-cmd" }, runMatch[2]));
    title = "";
  } else out.push(document.createTextNode(title));
  if (loc) out.push(document.createTextNode(" "), locationLink(loc));
  return out;
}

function locationLink(loc: { path: string; line?: number }): HTMLElement {
  return h("a", { class: "pn-loc", href: "#", onclick: (e) => { e.preventDefault(); command("openLocation", loc.path, loc.line ?? null); } }, loc.path);
}

// ---------------------------------------------------------------------------
// Answer tab
// ---------------------------------------------------------------------------

/** The page's frame, kept across renders of the same answer so its scripts keep their state. */
let answerFrameCache: { key: string; frame: HTMLIFrameElement } | null = null;

function renderAnswer(s: AnswerViewState): HTMLElement {
  const live = s.status === "answering";
  const head = h("header", { class: "pn-answer-head" },
    h("div", { class: "pn-kicker" }, s.kicker),
    h("h1", { class: "pn-answer-question" }, s.question),
    h("div", { class: "pn-answer-meta" },
      h("span", { class: "pn-muted" }, icon("sparkle", "pn-agent-mark"), ` ${s.meta}`),
      h("span", { class: "pn-answer-tools" },
        s.jump ? h("button", { class: "pn-btn pn-btn-sm", "data-link": s.jump.link, title: wt("Back to the code") }, icon("code"), ` ${s.jump.label}`) : null,
        h("button", { class: "pn-btn pn-btn-sm pn-btn-ghost", title: wt("More"), "aria-label": wt("More actions"), onclick: () => command("answerMenu", s.id) }, icon("ellipsis")),
      ),
    ),
    s.followUpOf ? h("div", { class: "pn-muted pn-answer-prev" }, wt("Follow-up to "), h("a", { href: "#", class: "pn-loc", onclick: (e) => { e.preventDefault(); command("openAnswer", s.followUpOf!.id); } }, s.followUpOf.question)) : null,
    s.stale ? h("div", { class: "pn-note pn-warn" }, icon("warning"), ` ${s.stale}`) : null,
  );
  const body = h("div", { class: "pn-answer-body" });
  if (s.page && s.status === "answered") {
    body.append(
      h("div", { class: "pn-answer-rule" }, h("span", {}, wt("Drawn by {agent} · the agent's own page, run in a sandbox: no network, no access to VS Code", { agent: s.agent }))),
      h("h2", { class: "pn-answer-title" }, s.page.title),
      cachedFrame(s),
    );
  } else if (s.text && (s.status === "text" || s.status === "stopped")) {
    body.append(
      h("div", { class: "pn-answer-rule" }, h("span", {}, s.status === "text" ? wt("Answered in text by {agent}", { agent: s.agent }) : wt("What it wrote before it stopped"))),
      h("div", { class: "pn-prose pn-answer-text" }, renderMarkdown(s.text)),
    );
  }
  if (s.quote && (live || (!s.page && !s.text))) {
    body.prepend(h("div", { class: "pn-quote" },
      h("div", { class: "pn-quote-head pn-muted" }, icon("file-code"), ` ${s.quote.header}`),
      h("pre", { class: "pn-quote-code" }, ...s.quote.lines.map((line, i) => h("div", { class: "pn-quote-line" }, h("span", { class: "pn-quote-n" }, String(s.quote!.start + i)), h("span", {}, line)))),
    ));
  }
  if (live || s.status === "failed" || (s.status === "stopped" && !s.text)) body.append(answerWork(s, live));
  else if (s.status === "stopped" || s.status === "text") body.append(h("div", { class: "pn-status" }, icon(s.status === "text" ? "info" : "debug-pause"), ` ${s.statusMessage ?? ""}`, h("button", { class: "pn-btn pn-btn-sm", onclick: () => command("answerMenu", s.id, "again") }, wt("Ask again"))));
  const foot = h("footer", { class: "pn-answer-foot" }, followUpBox(s));
  return h("div", { class: "pn-page pn-answer" }, head, ...renderPermissions(s, command), body, foot);
}

function cachedFrame(s: AnswerViewState): HTMLIFrameElement {
  const key = `${s.id}:${s.page!.html.length}:${s.page!.title}`;
  if (answerFrameCache?.key === key) return answerFrameCache.frame;
  const frame = answerFrame(s.page!.html, {
    link: (link) => post({ type: "link", link, action: "open" }),
    external: (url) => command("openAnswerExternal", s.id, url),
  });
  answerFrameCache = { key, frame };
  return frame;
}

/** While the agent works: what it does, what it writes, Stop. Also the end of a run that failed. */
function answerWork(s: AnswerViewState, live: boolean): HTMLElement {
  const elapsed = h("span", {}, fmtElapsed((s.endedAt ?? Date.now()) - s.startedAt));
  if (live) elapsedTimer = setInterval(() => (elapsed.textContent = fmtElapsed(Date.now() - s.startedAt)), 1000);
  const line = live
    ? h("div", { class: "pn-answer-working" },
        h("div", { class: "pn-spinner" }),
        h("b", {}, wt("{agent} is answering", { agent: s.agent })), h("span", { class: "pn-muted" }, " · ", elapsed, s.cost ? ` · ${s.cost}` : ""),
        h("button", { class: "pn-btn pn-btn-sm pn-answer-stop", onclick: () => command("stopAnswer", s.id) }, h("span", { class: "pn-stop" }), wt("Stop")),
      )
    : h("div", { class: `pn-status${s.status === "failed" ? " pn-status-error" : ""}` }, icon(s.status === "failed" ? "error" : "debug-pause"), ` ${s.statusMessage ?? ""}`,
        ...(s.signIn ?? []).map((label) => h("button", { class: "pn-btn pn-btn-sm", onclick: () => command("signIn", label) }, s.signIn!.length === 1 ? wt("Sign in") : wt("Sign in: {label}", { label }))),
        h("button", { class: "pn-btn pn-btn-sm", onclick: () => command("answerMenu", s.id, "again") }, wt("Ask again")));
  const rows = s.activity.filter((a) => a.kind !== "message");
  return h("div", { class: "pn-answer-work" },
    line,
    rows.length ? h("div", { class: "pn-activity-list pn-answer-activity", role: "log", "aria-live": "polite" }, ...rows.map(activityRow)) : null,
    live && s.stream ? h("div", { class: "pn-answer-stream" }, s.stream) : null,
  );
}

function followUpBox(s: AnswerViewState): HTMLElement {
  const input = h("input", {
    class: "pn-ask-input",
    type: "text",
    placeholder: s.canFollowUp ? wt("Ask a follow-up…") : wt("{agent} is answering…", { agent: s.agent }),
    "aria-label": wt("Ask a follow-up question"),
    disabled: !s.canFollowUp,
    maxlength: 2000,
  }) as HTMLInputElement;
  input.addEventListener("keydown", (e) => {
    if ((e as KeyboardEvent).key !== "Enter" || !input.value.trim()) return;
    e.preventDefault();
    command("followUp", s.id, input.value.trim());
    input.value = "";
  });
  return h("div", { class: "pn-ask pn-ask-follow" }, icon("sparkle", "pn-ask-icon"), input, h("span", { class: "pn-muted pn-ask-hint" }, wt("continues this conversation")));
}

// ---------------------------------------------------------------------------
// Links: click opens, hover shows the code-intelligence popover
// ---------------------------------------------------------------------------

let nextReq = 1;
const linkRequests = new Map<number, (info: LinkInfo) => void>();
let popover: HTMLElement | null = null;
let hoverTimer: ReturnType<typeof setTimeout> | null = null;
let hideTimer: ReturnType<typeof setTimeout> | null = null;
let popoverFor: Element | null = null;

function linkTarget(el: EventTarget | null): Element | null {
  return el instanceof Element ? el.closest("[data-link]") : null;
}

document.addEventListener("click", (e) => {
  const ext = e.target instanceof Element ? e.target.closest("[data-external]") : null;
  if (ext) {
    e.preventDefault();
    // In an answer tab the link is the agent's: open it only after the confirm (openAnswerExternal).
    if (state?.mode === "answer") command("openAnswerExternal", state.id, ext.getAttribute("data-external"));
    else command("openExternal", ext.getAttribute("data-external"));
    return;
  }
  const action = e.target instanceof Element ? e.target.closest("[data-popover-action]") : null;
  if (action) {
    e.preventDefault();
    post({ type: "link", link: action.getAttribute("data-popover-link") ?? "", action: action.getAttribute("data-popover-action") as "open" | "definition" | "references" });
    hidePopover();
    return;
  }
  const link = linkTarget(e.target);
  if (!link) return;
  e.preventDefault();
  post({ type: "link", link: link.getAttribute("data-link") ?? "", action: "open" });
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") hidePopover();
  if (e.key !== "Enter") return;
  const link = linkTarget(document.activeElement);
  if (link) post({ type: "link", link: link.getAttribute("data-link") ?? "", action: "open" });
});

function scheduleShow(el: Element): void {
  if (hideTimer) clearTimeout(hideTimer);
  if (popoverFor === el) return;
  if (hoverTimer) clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => showPopover(el), 350);
}

document.addEventListener("mouseover", (e) => {
  if (e.target instanceof Element && e.target.closest(".pn-popover")) {
    if (hideTimer) clearTimeout(hideTimer);
    return;
  }
  const link = linkTarget(e.target);
  if (link) scheduleShow(link);
});
document.addEventListener("mouseout", (e) => {
  const to = (e as MouseEvent).relatedTarget;
  if (to instanceof Element && (to.closest(".pn-popover") || linkTarget(to) === popoverFor)) return;
  if (hoverTimer) clearTimeout(hoverTimer);
  hideTimer = setTimeout(hidePopover, 250);
});
document.addEventListener("focusin", (e) => {
  const link = linkTarget(e.target);
  if (link) scheduleShow(link);
});

function hidePopover(): void {
  popover?.remove();
  popover = null;
  popoverFor = null;
}

function showPopover(el: Element): void {
  const link = el.getAttribute("data-link");
  if (!link) return;
  hidePopover();
  popoverFor = el;
  const box = h("div", { class: "pn-popover", role: "dialog", "aria-label": `About ${link}` }, h("div", { class: "pn-muted pn-pop-pad" }, wt("Asking the language server…")));
  popover = box;
  document.body.append(box);
  place(box, el);
  const reqId = nextReq++;
  linkRequests.set(reqId, (info) => {
    if (popover !== box) return;
    box.replaceChildren(...popoverBody(info, link));
    place(box, el);
  });
  post({ type: "linkInfo", reqId, link });
}

function place(box: HTMLElement, el: Element): void {
  const r = el.getBoundingClientRect();
  const width = Math.min(480, window.innerWidth - 24);
  box.style.width = `${width}px`;
  const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12));
  box.style.left = `${left + window.scrollX}px`;
  const below = r.bottom + 6;
  const height = box.offsetHeight;
  const top = below + height > window.innerHeight && r.top - height - 6 > 0 ? r.top - height - 6 : below;
  box.style.top = `${top + window.scrollY}px`;
}

function popoverBody(info: LinkInfo, link: string): Node[] {
  if (!info.ok) return [h("div", { class: "pn-pop-pad" }, h("div", { class: "pn-pop-title" }, info.label), h("div", { class: "pn-muted" }, info.message ?? wt("Not found.")))];
  const nodes: Node[] = [h("div", { class: "pn-pop-head" }, h("b", { class: "pn-mono" }, info.label), info.location ? h("span", { class: "pn-muted pn-mono" }, info.location) : null)];
  if (info.hover) nodes.push(h("div", { class: "pn-pop-hover pn-prose" }, renderMarkdown(info.hover)));
  const facts = h("div", { class: "pn-pop-facts" });
  if (info.chapter) {
    facts.append(h("span", { class: "pn-cdot", style: `background:${info.chapter.color}` }), wt(" Changed in "), h("b", {}, wt("Chapter {n} · {title}", { n: info.chapter.n, title: info.chapter.title })));
    if (info.chapter.reviewed) facts.append(h("span", { class: "pn-ok" }, wt(" ✓ reviewed")));
  } else if (!info.inChange) facts.append(h("span", { class: "pn-muted" }, wt("Not changed in this guide")));
  if (info.references !== undefined) facts.append(h("span", { class: "pn-muted" }, info.references === 1 ? wt(" · {n} reference", { n: info.references }) : wt(" · {n} references", { n: info.references })));
  if (info.definedIn) facts.append(h("span", { class: "pn-muted" }, wt(" · defined in {path}", { path: info.definedIn })));
  nodes.push(facts);
  const isSymbol = link.startsWith("symbol:");
  nodes.push(h("div", { class: "pn-pop-actions" },
    h("button", { class: "pn-btn pn-btn-primary pn-btn-sm", "data-popover-action": "open", "data-popover-link": link }, info.inChange ? wt("Open diff") : wt("Open file")),
    isSymbol || link.startsWith("code:") ? h("a", { href: "#", "data-popover-action": "definition", "data-popover-link": link }, wt("Go to definition")) : null,
    isSymbol || link.startsWith("code:") ? h("a", { href: "#", "data-popover-action": "references", "data-popover-link": link }, wt("Find references")) : null,
    h("span", { class: "pn-muted pn-mono pn-pop-link" }, link),
  ));
  return nodes;
}

post({ type: "ready" });
