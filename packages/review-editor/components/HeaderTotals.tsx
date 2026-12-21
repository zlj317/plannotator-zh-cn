import React from 'react';
import { formatCount } from '@plannotator/ui/utils/countFormat';
import { t } from '@plannotator/ui/utils/i18n';

const filesPhrase = (n: number) => (n === 1 ? t('1 file') : t('{n} files', { n }));
const addedPhrase = (n: number) => (n === 1 ? t('1 line added') : t('{n} lines added', { n }));
const removedPhrase = (n: number) => (n === 1 ? t('1 line removed') : t('{n} lines removed', { n }));

export const HeaderTotals: React.FC<{ files: ReadonlyArray<{ additions: number; deletions: number }> }> = ({ files }) => {
  const additions = files.reduce((sum, file) => sum + file.additions, 0);
  const deletions = files.reduce((sum, file) => sum + file.deletions, 0);
  if (additions === 0 && deletions === 0) return null;
  return (
    <span
      className="flex-shrink-0 flex items-center gap-1.5 text-[12px] tabular-nums"
      data-header-totals=""
      title={t('{files}: {added}, {removed}', {
        files: filesPhrase(files.length),
        added: addedPhrase(additions),
        removed: removedPhrase(deletions),
      })}
    >
      {additions > 0 && <span className="text-success">+{formatCount(additions)}</span>}
      {deletions > 0 && <span className="text-destructive">−{formatCount(deletions)}</span>}
    </span>
  );
};
