/**
 * The reply box's default words: the Inbox's own, character for character, so the Inbox passes no `words` and draws
 * exactly what it draws today. Each comes from the Inbox file named beside it. A host overrides any of them with
 * `words?: Partial<ReplyBoxWords>`. Frozen: a host cannot change everyone's defaults.
 *
 * 组合型词条在函数体内查表（渲染期调用，字典此时已注入）；纯字符串词条在使用处包 t()。
 */
import { t } from '../../../utils/i18n';
import type { ReplyBoxWords } from './types';

export const REPLY_BOX_WORDS: Readonly<ReplyBoxWords> = Object.freeze({
  // components/reply/ReplyBox.tsx
  closeTip: 'Close (Esc). Your words stay as a draft.',
  closeLabel: 'Close the reply box (your draft is kept)',
  replyTo: (names: string) => t('Reply to {names}', { names }),
  destination: 'your reply',
  send: 'Send',
  skillsTip: 'Skills (or type / in the reply)',
  skillsLabel: 'Skills',
  noSkills: 'No skills are installed',
  filesCount: (count: number) => t('{n} files', { n: count }),
  filesCountLabel: (count: number) => t('{n} files attached. Show them', { n: count }),
  discardTip: 'Discard this draft',
  discardLabel: 'Discard draft',
  discardMineTip: 'Discard your words; the other window’s draft stays',
  discardMineLabel: 'Discard my words',
  dropToAttach: 'Drop to attach',
  skipped: (count: number) => (count === 1 ? t('1 question will be skipped when you send.') : t('{n} questions will be skipped when you send.', { n: count })),
  // sendFailure.ts
  sendFailed: 'The reply was not sent. Send again to retry.',
  uploading: 'Wait for the files to finish uploading.',
  // components/ReplyRecipient.tsx
  recipientTo: 'to',
  recipientEnded: 'ended',
  recipientReader: 'Not woken',
  recipientOld: 'Update',
  recipientCount: (count: number) => t('{n} agents', { n: count }),
  recipientChange: (names: string, ended: boolean, noun: 'reply' | 'message') =>
    t('To {names}{ended}. Change who gets this {noun}', { names, ended: ended ? t(', ended') : '', noun: noun === 'reply' ? t('reply') : t('message') }),
  recipientList: (noun: 'reply' | 'message') => t('Who gets this {noun}', { noun: noun === 'reply' ? t('reply') : t('message') }),
  recipientStartLabel: (label: string, project: string) => t('{label} in {project}', { label, project }),
  recipientStartIn: (project: string) => t('in {project}', { project }),
  recipientStartsLater: "starts when it's back",
  recipientRemoveButton: 'Remove',
  recipientRemove: (name: string) => t('Remove {name} from this thread', { name }),
  recipientAlso: (name: string) => t('Also send to {name}', { name }),
  recipientTagAnother: 'Tag another agent',
  recipientAddHead: 'Add an agent',
  recipientHandTo: 'hand off to',
  recipientHandOffTo: 'Hand off to',
  recipientHandOff: 'Hand off',
  recipientHandOffThread: 'Hand off this thread',
  recipientEndedFold: (count: number) => t('{n} ended', { n: count }),
  // agents/AgentsSection.tsx (the sidebar agent row's ⋯ and its Rename…)
  recipientOptions: (name: string) => t('{name} options', { name }),
  recipientRename: 'Rename…',
  // tags.ts agentName
  recipientUnknownAgent: 'An agent',
  // tags.ts namesList
  listJoin: ', ',
  listJoinLast: ' and ',
  // components/ComposerFieldBase.tsx
  tagsNone: 'No agent to tag: none is live, and none reads the Inbox yet.',
  tagsCount: (count: number) => (count === 1 ? t('1 agent') : t('{n} agents', { n: count })),
} satisfies ReplyBoxWords);
