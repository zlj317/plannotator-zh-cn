/**
 * Re-ask (approval "inbox-reask", 2026-10-20): the person asks the agent
 * that asked for its questions still open in the thread again, together in
 * one new message, with fresh context. The agent's new message replaces the
 * old cards (`Replaces:` lines) or closes those that no longer apply
 * (`supersedes`); until then the old ones stay open.
 *
 * Pure: which sessions a Re-ask goes to, and the words around it. One note
 * per session (owner's rule 3): a thread where two sessions asked gets two.
 * Picks the person made and has not sent go with the note as answers
 * (owner's rule 2); only the rest are asked again.
 */

import type { InboxMessageWire, InboxQuestion } from '@plannotator/core/inbox-types';
import { agentName } from '@plannotator/core/inbox-format';
import { isReaskNote, isWaiting, itemsOf, type ReaskTarget } from '@plannotator/core/inbox-reask';
import { t } from '../../utils/i18n';

// Which sessions a Re-ask goes to lives in core (the server's Re-ask all takes the same ones); kept here by name.
export { reaskTargets, type ReaskTarget } from '@plannotator/core/inbox-reask';

/**
 * Re-ask is offered when a question or action item waits in the thread (open,
 * or a question picked and not sent; owner, 2026-10-23: "re-ask should show
 * for even 1 question back in a thread") and some session has an open one it
 * can be asked for again. `messages`: the thread's live ones.
 */
export function reaskOffered(targets: readonly ReaskTarget[], messages?: readonly InboxMessageWire[]): boolean {
  const waiting = messages
    ? messages.reduce((n, m) => n + (m.author.kind === 'agent' ? itemsOf(m).filter(isWaiting).length : 0), 0)
    : targets.reduce((n, t) => n + t.open + t.picked, 0);
  return waiting >= 1 && targets.some((t) => t.kind === 'reask' && t.open > 0);
}

/** "Claude Code", "Claude Code and Pi", or "2 sessions" when two share a name. */
export function reaskWho(targets: readonly ReaskTarget[]): string {
  const names = targets.filter((t) => t.kind === 'reask').map((t) => t.name);
  if (names.length === 1) return names[0]!;
  if (new Set(names).size < names.length) return t('{n} sessions', { n: names.length });
  return t('{list} and {last}', { list: names.slice(0, -1).join(', '), last: names.at(-1) ?? '' });
}

/**
 * "the open question", "the 3 open questions", "the open action item", "the 2
 * open questions and 1 action item": what a Re-ask asks about.
 */
export function reaskItems(open: number, actions: number): string {
  const questions = open - actions;
  if (actions === 0) return open === 1 ? t('the open question') : t('the {n} open questions', { n: open });
  if (questions === 0) return actions === 1 ? t('the open action item') : t('the {n} open action items', { n: actions });
  return t('the {questions} and {actions}', {
    questions: questions === 1 ? t('1 open question') : t('{n} open questions', { n: questions }),
    actions: actions === 1 ? t('1 action item') : t('{n} action items', { n: actions }),
  });
}

/** The button's tooltip: what pressing it does. */
export function reaskTooltip(targets: readonly ReaskTarget[]): string {
  const open = targets.reduce((n, t) => n + t.open, 0);
  const actions = targets.reduce((n, t) => n + (t.actions ?? 0), 0);
  const picks = targets.reduce((n, t) => n + t.picked, 0);
  const several = targets.filter((t) => t.kind === 'reask').length > 1;
  const pickWords = picks === 1 ? t(' Your 1 pick is sent too.') : picks > 0 ? t(' Your {n} picks are sent too.', { n: picks }) : '';
  // One open question or action item: singular words, nothing to put "together".
  if (open === 1) {
    const item = actions === 1 ? t('the open action item') : t('the open question');
    return t('Ask {who} to ask {item} again, with fresh context. If it no longer applies, it is closed; until then it stays open here.{picks}', { who: reaskWho(targets), item, picks: pickWords });
  }
  if (actions > 0) {
    const items = reaskItems(open, actions).replace(/^the /, several ? 'their ' : 'the ');
    return t('Ask {who} to ask {items} again, {together} with fresh context. Those that no longer apply are closed; until then they stay open here.{picks}', { who: reaskWho(targets), items, together: several ? t('each together in one message') : t('together in one message'), picks: pickWords });
  }
  const what = several
    ? t('their {n} open questions again, each together in one message with fresh context', { n: open })
    : t('the {n} open questions again, together in one message with fresh context', { n: open });
  return t('Ask {who} to ask {what}. Questions that no longer apply are closed; until then they stay open here.{picks}', { who: reaskWho(targets), what, picks: pickWords });
}

/** The note's line in the thread. `picks`: answers that went with it; `actions`: how many of `asked` are action items. */
export function reaskNoteSentence(agent: string, asked: number, picks: number, actions = 0): string {
  const withPicks = (line: string) => (picks === 1 ? `${line}${t(' Your 1 pick went with it.')}` : picks > 0 ? `${line}${t(' Your {n} picks went with it.', { n: picks })}` : line);
  if (actions > 0) {
    const items = reaskItems(asked, actions);
    const line =
      asked === 1
        ? t('You asked {agent} to ask {items} again. It stays open here until it does.', { agent, items })
        : t('You asked {agent} to ask {items} again, together in one message. They stay open here until it does.', { agent, items });
    return withPicks(line);
  }
  const head =
    asked === 1
      ? t('You asked {agent} to ask the open question again. It stays open here until it does.', { agent })
      : t('You asked {agent} to ask the {n} open questions again, together in one message. They stay open here until it does.', { agent, n: asked });
  return withPicks(head);
}

/**
 * The note a question was last asked again in, while it is still open.
 * `messageId`: the message that holds the question (not the question's own
 * `message_id`, which a record may lack).
 */
export function reaskedIn(
  messages: readonly InboxMessageWire[],
  messageId: string,
  question: Pick<InboxQuestion, 'key' | 'state'>,
): InboxMessageWire | null {
  if (question.state !== 'open') return null;
  const id = `${messageId}/${question.key}`;
  return [...messages].reverse().find((m) => isReaskNote(m) && (m.reask ?? []).includes(id)) ?? null;
}

/** Who a Re-ask note went to: the agent of the message it answers, else `fallback` (the thread's asker). */
export function reaskNoteAgent(answered: InboxMessageWire['author'] | undefined, fallback: string): string {
  return answered?.kind === 'agent' ? agentName(answered) : fallback;
}
