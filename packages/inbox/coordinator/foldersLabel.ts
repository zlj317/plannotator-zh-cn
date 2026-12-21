/**
 * What the sidebar calls its folders section (`data-sidebar-section="projects"`): "Projects", and "Folders" while the
 * coordinator switch is on (the person kept it when the coordinators' section got its own name back, 2026-12-15). The Routines slot
 * is "Super threads" while they are on (Sidebar.tsx draws the group there). Every place that names an item reads it here: its
 * heading, its sort's spoken words, the sidebar's menu and Customize sidebar.
 */
import { inboxSidebarSpec, type InboxSidebarItem } from '@plannotator/core/inbox-sidebar';
import { t } from '@plannotator/ui/utils/i18n';
import { useCoordinators } from './coordinatorStore';
import { useSuperOn } from '../super/superOn';

export function useSidebarItemLabel(): (item: InboxSidebarItem) => string {
  const { on } = useCoordinators();
  const superOn = useSuperOn();
  // 注册表标签保持英文原值（逻辑/测试依赖），只在显示出口翻译。
  return (item) => t(item === 'projects' && on ? 'Folders' : item === 'scheduled' && superOn ? 'Super threads' : inboxSidebarSpec(item).label);
}
