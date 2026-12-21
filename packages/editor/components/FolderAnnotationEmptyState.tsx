import React from 'react';
import { Button } from '@plannotator/ui/components/ui/button';
import { t } from '@plannotator/ui/utils/i18n';

export function FolderAnnotationEmptyState({
  compactTouchLayout,
  onChooseFile,
}: {
  compactTouchLayout: boolean;
  onChooseFile: () => void;
}) {
  return (
    <div className="w-full flex justify-center">
      <div className="w-full max-w-3xl p-12 text-center text-muted-foreground">
        <p className="text-lg font-medium mb-2">{t('Select a file to annotate')}</p>
        <p className="text-sm">
          {compactTouchLayout
            ? t('Choose a markdown, text, HTML, or diagram file to begin.')
            : t('Pick a markdown, HTML, or diagram file from the sidebar to begin.')}
        </p>
        {compactTouchLayout && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-4"
            onClick={onChooseFile}
          >
            {t('Choose a file')}
          </Button>
        )}
      </div>
    </div>
  );
}
