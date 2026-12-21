/**
 * Every word the recipient chip and its list say, as `words?: Partial<RecipientWords>`: the contract's own keys
 * (`ReplyBoxWords`), whose defaults are `REPLY_BOX_WORDS`, the Inbox's character for character, so the Inbox passes
 * none. A host may pass its whole `Partial<ReplyBoxWords>`: the keys here are read, the others ignored.
 */
import type { RecipientState, ReplyBoxWords } from '../types';
import { REPLY_BOX_WORDS } from '../words';
import { t } from '../../../../utils/i18n';

export type RecipientWords = Pick<
  ReplyBoxWords,
  | 'recipientTo'
  | 'recipientEnded'
  | 'recipientReader'
  | 'recipientOld'
  | 'recipientCount'
  | 'recipientChange'
  | 'recipientList'
  | 'recipientStartLabel'
  | 'recipientStartIn'
  | 'recipientStartsLater'
  | 'recipientRemoveButton'
  | 'recipientRemove'
  | 'recipientAlso'
  | 'recipientTagAnother'
  | 'recipientAddHead'
  | 'recipientHandTo'
  | 'recipientHandOff'
  | 'recipientHandOffThread'
  | 'recipientEndedFold'
  | 'recipientOptions'
  | 'recipientRename'
  | 'recipientUnknownAgent'
  | 'listJoin'
  | 'listJoinLast'
>;

/**
 * The defaults with a host's words over them; the defaults themselves while the host passes none. A key the host
 * leaves undefined keeps its default.
 */
export function recipientWords(words: Partial<RecipientWords> | undefined): RecipientWords {
  if (!words) return REPLY_BOX_WORDS;
  const given = Object.fromEntries(Object.entries(words).filter(([, value]) => value !== undefined));
  return { ...REPLY_BOX_WORDS, ...given };
}

/** A row's quiet word for its state ("ended"), or null while it is live. */
export function quietWord(state: RecipientState, words: Pick<ReplyBoxWords, 'recipientEnded' | 'recipientReader' | 'recipientOld'> = REPLY_BOX_WORDS): string | null {
  if (state === 'ended') return t(words.recipientEnded);
  if (state === 'reader') return t(words.recipientReader);
  if (state === 'old') return t(words.recipientOld);
  return null;
}
