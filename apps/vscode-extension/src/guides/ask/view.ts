/**
 * What the answer tab and the Guide tab's answer list show, from a saved
 * answer and, while it is being answered, the live run. No `vscode` here.
 */

import type { ActivityRow, AnswerListItem, AnswerViewState } from "../webview-protocol";
import type { AnswerRecord, AskAbout } from "./answers";
import type { AskRunState } from "./session";
import { et } from "../../i18n";

function base(path: string): string {
  return path.split("/").pop() ?? path;
}

function linesLabel(lines: { start: number; end: number }): string {
  return lines.start === lines.end ? `${lines.start}` : `${lines.start}–${lines.end}`;
}

/** The path the lines asked about have on their side: the old path of a renamed file on the old side. */
function shownPath(about: AskAbout): string {
  return about.side === "base" && about.oldPath ? about.oldPath : about.path ?? "";
}

/** "deliver.ts · lines 25–31", "deliver.ts", "Chapter 2". */
export function aboutShort(about: AskAbout): string {
  if (about.kind === "chapter" || !about.path) return et("Chapter {chapter}", { chapter: about.chapter + 1 });
  if (about.kind === "selection" && about.lines) {
    const one = about.lines.start === about.lines.end;
    return et(one ? "{file} · line {lines}" : "{file} · lines {lines}", { file: base(shownPath(about)), lines: linesLabel(about.lines) }) + (about.side === "base" ? et(" (old)") : "");
  }
  return base(about.path);
}

/** "deliver.ts · lines 25–31" for the question box title; "chapter 2" for a chapter. */
export function aboutTitle(about: AskAbout): string {
  return about.kind === "chapter" || !about.path ? et("chapter {chapter}", { chapter: about.chapter + 1 }) : aboutShort(about);
}

/** What goes with the question, for the question box's last line. */
export function goesWith(about: AskAbout): string[] {
  const out: string[] = [];
  if (about.kind === "selection" && about.path && about.lines) out.push(`${base(about.path)} ${linesLabel(about.lines)}`);
  if (about.kind !== "chapter" && about.path) out.push(about.kind === "file" ? et("{file} and its diff", { file: base(about.path) }) : et("the file's diff"));
  if (about.kind === "chapter") out.push(et("Chapter {chapter}, its overview and its files' diffs", { chapter: about.chapter + 1 }));
  else out.push(et("Chapter {chapter}", { chapter: about.chapter + 1 }));
  out.push(et("the guide"));
  return out;
}

export function relativeTimeShort(at: number, now: number): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return et("just now");
  const m = Math.round(s / 60);
  if (m < 60) return et("{n}m", { n: m });
  const h = Math.round(m / 60);
  if (h < 24) return et("{n}h", { n: h });
  const d = Math.round(h / 24);
  return d === 1 ? et("yesterday") : et("{n}d", { n: d });
}

function relativeTimeLong(at: number, now: number): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return et("just now");
  const m = Math.round(s / 60);
  if (m < 60) return et(m === 1 ? "{n} minute ago" : "{n} minutes ago", { n: m });
  const h = Math.round(m / 60);
  if (h < 24) return et(h === 1 ? "{n} hour ago" : "{n} hours ago", { n: h });
  const d = Math.round(h / 24);
  return d === 1 ? et("yesterday") : et("{n} days ago", { n: d });
}

function money(cost: { amount: number } | undefined): string | null {
  return cost ? `$${cost.amount.toFixed(2)}` : null;
}

function fmt(ms: number): string {
  return `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
}

export function activityRows(state: AskRunState): ActivityRow[] {
  return state.activity.map((a) => ({ id: a.id, at: fmt(a.at), kind: a.kind, title: a.title, ...(a.detail && { detail: a.detail }), ...(a.status && { status: a.status }), ...(a.isError && { isError: true }), ...(a.locations && { locations: a.locations }) }));
}

export interface AnswerViewInput {
  record: AnswerRecord;
  /** The live run, while it answers (or just after). */
  run?: AskRunState | null;
  followUpOf?: { id: string; question: string } | null;
  stale?: string | null;
  /** Another question of this guide is being answered (no follow-up until it ends). */
  busy?: boolean;
  now: number;
}

export function answerViewState(input: AnswerViewInput): AnswerViewState {
  const { record, run, now } = input;
  const status = run && (run.status === "starting" || run.status === "working") ? "answering" : record.status;
  const about = record.about;
  const short = about.kind === "selection" && about.lines ? `${base(shownPath(about))} ${linesLabel(about.lines)}` : base(shownPath(about));
  const where = about.kind === "chapter" || !about.path ? et("Chapter {chapter}", { chapter: about.chapter + 1 }) : et("Chapter {chapter} · {rest}", { chapter: about.chapter + 1, rest: short });
  const model = run?.appliedModel ?? record.agent.model?.label;
  const effort = run?.appliedEffort ?? record.agent.effort?.label;
  const elapsed = record.answeredAt ? `${Math.max(1, Math.round((record.answeredAt - record.askedAt) / 1000))}s` : null;
  const cost = money(run?.cost ?? record.cost);
  const meta = [record.agent.label, model, effort?.toLowerCase(), status === "answering" ? null : elapsed, status === "answering" ? null : cost, relativeTimeLong(record.answeredAt ?? record.askedAt, now)].filter(Boolean).join(" · ");
  const jump = about.kind === "chapter" || !about.path
    ? { label: et("Chapter {chapter}", { chapter: about.chapter + 1 }), link: `chapter:${about.chapter + 1}` }
    : about.kind === "selection" && about.lines && about.side !== "base"
      ? { label: et("Lines {lines}", { lines: linesLabel(about.lines) }), link: `code:${about.path}#L${about.lines.start}${about.lines.end !== about.lines.start ? `-L${about.lines.end}` : ""}` }
      : { label: base(about.path), link: `code:${about.path}` };
  const quote = about.kind === "selection" && about.code && about.lines
    ? {
        header:
          et(about.lines.start === about.lines.end ? "{file} · line {lines}" : "{file} · lines {lines}", { file: shownPath(about), lines: linesLabel(about.lines) }) +
          (about.side === "base" ? et(" · old version") : record.headSha ? et(" · head {sha}", { sha: record.headSha.slice(0, 7) }) : ""),
        start: about.lines.start,
        lines: about.code.split("\n").slice(0, 40),
      }
    : null;
  const page = run?.answer ?? (record.html && record.title ? { title: record.title, html: record.html } : null);
  return {
    mode: "answer",
    id: record.id,
    question: record.question,
    kicker: et("Answer · {where}", { where }),
    agent: record.agent.label,
    meta,
    jump,
    quote,
    status: status === "answering" ? "answering" : page && status === "answered" ? "answered" : status,
    statusMessage: run?.statusMessage ?? record.statusMessage ?? null,
    startedAt: run?.startedAt ?? record.askedAt,
    endedAt: run?.endedAt ?? record.answeredAt ?? null,
    cost,
    activity: run ? activityRows(run) : [],
    stream: run?.stream ?? "",
    page,
    text: run?.text ?? record.text ?? null,
    stale: input.stale ?? null,
    followUpOf: input.followUpOf ?? null,
    canFollowUp: status !== "answering" && !input.busy,
    pendingPermissions: (run?.pendingPermissions ?? []).map((p) => ({ id: p.id, title: p.title, kind: p.kind ?? null, target: p.target ?? null, options: p.options })),
    offerAutoApprove: !!run?.offerAutoApprove && !run?.autoApprove,
    approvals: { auto: !!run?.autoApprove, mode: run?.permissiveMode ?? null },
    signIn: run?.signIn ? (run.signIn.logins.length ? run.signIn.logins.map((l) => l.label) : [et("Sign in")]) : null,
  };
}

export function answerListItem(record: AnswerRecord, now: number, live: boolean): AnswerListItem {
  return {
    id: record.id,
    question: record.question,
    sub: record.about.kind === "chapter" ? et("Chapter {chapter}", { chapter: record.about.chapter + 1 }) : aboutShort(record.about),
    when: live ? et("answering") : relativeTimeShort(record.answeredAt ?? record.askedAt, now),
    isNew: !record.seen && record.status !== "answering",
    status: live ? "answering" : record.status,
  };
}

/** "Claude Code · Sonnet · low · answers $0.05" under a chapter's answers. */
export function answersFooter(records: readonly AnswerRecord[]): string | undefined {
  if (!records.length) return undefined;
  const last = records[0];
  const total = records.reduce((sum, r) => sum + (r.cost?.amount ?? 0), 0);
  return [last.agent.label, last.agent.model?.label, last.agent.effort?.label.toLowerCase(), total > 0 ? et("answers {cost}", { cost: `$${total.toFixed(2)}` }) : null].filter(Boolean).join(" · ");
}
