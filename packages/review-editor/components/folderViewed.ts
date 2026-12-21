import { t } from '@plannotator/ui/utils/i18n';
import type { FileTreeNode } from '../utils/buildFileTree';

/** What a folder's "Mark N files viewed" row does: the files it changes, and to which state. */
export interface FolderViewedAction {
  viewed: boolean;
  paths: string[];
}

/**
 * The files a folder (or a group heading) holds, nested folders included. The tree is built from the files the
 * filter shows (`buildFileTree(files, visiblePaths)`), so a file a filter hides is never here and never changed;
 * a viewed file that Hide viewed leaves out is here, as it is still under the folder.
 */
export function filesUnder(nodes: readonly FileTreeNode[]): string[] {
  const out: string[] = [];
  const walk = (list: readonly FileTreeNode[]) => {
    for (const node of list) {
      if (node.type === 'file') out.push(node.file?.path ?? node.path);
      else walk(node.children ?? []);
    }
  };
  walk(nodes);
  return out;
}

/**
 * Marks the files not yet viewed; when every one is viewed, unmarks them all (the per-file Viewed checkbox toggles
 * both ways). Null when the folder holds no file.
 */
export function folderViewedAction(paths: readonly string[], viewedFiles: ReadonlySet<string>): FolderViewedAction | null {
  if (paths.length === 0) return null;
  const notViewed = paths.filter((path) => !viewedFiles.has(path));
  if (notViewed.length > 0) return { viewed: true, paths: notViewed };
  return { viewed: false, paths: [...paths] };
}

export function folderViewedLabel(action: FolderViewedAction): string {
  const viewed = action.viewed ? 'viewed' : 'not viewed';
  return action.paths.length === 1
    ? t(`Mark 1 file ${viewed}`)
    : t(`Mark {n} files ${viewed}`, { n: action.paths.length });
}
