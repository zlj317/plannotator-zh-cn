import { inboxId } from '@plannotator/core/inbox-types';
import { t } from '@plannotator/ui/utils/i18n';
import { inboxApi } from '../api';
import type { InboxToastModel } from '../components/Toast';
import { errorToast } from '../toastError';
import type { ComposeHeld } from './ComposeDialog';

type Toast = Omit<InboxToastModel, 'id'>;

/**
 * Remote launch: the toast for a new session held for a linked machine (`ComposeHeld`). Asleep, it says the agent
 * starts there when that machine is back; otherwise it is on its way ("Sending to Mac mini…"). While the write has not
 * left, Cancel takes it back (`POST /api/inbox/outbox/:key/cancel`) and the next toast says nothing was sent, or why
 * not (it already went). Cancelled, its words and files go back in Drafts (the draft it was sent from is gone here), and `kept`
 * runs. `show` replaces the window's one toast; `dismiss` closes it.
 */
export function heldLaunchToast(held: ComposeHeld, show: (toast: Toast, ms: number) => void, dismiss: () => void, kept?: () => void): { toast: Toast; ms: number } {
  const lead = !held.asleep
    ? t('Sending to {machine}…', { machine: held.machineName })
    : held.first
      ? t("Waiting for {machine}. It {first} and starts {agent} when it's back.", { machine: held.machineName, first: held.first, agent: held.agentName })
      : t("{agent} starts on {machine} when it's back", { agent: held.agentName, machine: held.machineName });
  if (!held.queued) return { toast: { icon: 'clock', lead }, ms: 7000 };
  return {
    toast: {
      icon: 'clock',
      lead,
      action: {
        label: t('Cancel'),
        onPress: () => {
          dismiss();
          void inboxApi
            .cancelOutbox(held.key)
            .then(async () => {
              const saved = await inboxApi
                .saveDraft(inboxId('drf'), { ...held.words, to: null, project: null, files: held.files ?? [], base: null })
                .then(() => true, () => false);
              if (saved) kept?.();
              show({ icon: 'check', lead: saved ? t('Cancelled. Nothing was sent; your words are in Drafts.') : t('Cancelled. Nothing was sent.') }, 7000);
            })
            .catch((cause) => show(errorToast(cause, t('It was not cancelled.')), 7000));
        },
      },
    },
    // Long enough to read and change one's mind.
    ms: 12_000,
  };
}
