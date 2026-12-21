/**
 * Inbox 分区名与分组名的翻译出口（中文本地化）。
 *
 * 这些名字由 `@plannotator/core` 生成（`INBOX_SECTIONS`、`INBOX_PRIORITY_GROUP`、
 * `INBOX_SNOOZED_BAND`、`INBOX_DONE_BAND`、`INBOX_SHIPPING_BAND`）。core 不依赖
 * `@plannotator/ui`（也不能依赖），所以翻译只能在**展示出口**做，这里就是那个唯一的出口：
 * 侧栏、列表、置顶星标、看板、搜索都用这里，避免同一个分区在不同地方各叫一个名字。
 *
 * 不翻译的地方：
 * - 发给智能体 / 服务器的文本（`packages/server/inbox-mcp.ts` 的 `sectionLabel`）；
 * - `InboxSectionId` / `InboxListGroupId` 的值本身，`data-section-*` 等匹配串；
 * - `packages/core` 里的英文常量（保持原样，供上面的英文兜底与比较使用）。
 */
import { INBOX_SECTIONS, type InboxSectionId } from '@plannotator/core/inbox-types';
import { t } from '@plannotator/ui/utils/i18n';

/** core 为一个分区生成的英文名；未知分区返回 null（调用方自行兜底）。 */
function englishSectionLabel(id: string): string | null {
  return INBOX_SECTIONS.find((section) => section.id === id)?.label ?? null;
}

/** 分区名的显示文本：`Waiting on you` → `等你处理`。 */
export function sectionLabel(id: string, fallback?: string): string {
  const english = englishSectionLabel(id) ?? fallback;
  return english ? t(english) : id;
}

/** 同上，但分区为空时给 null（`aria-label` 拼接用）。 */
export function sectionLabelOrNull(id: string | null | undefined, fallback?: string): string | null {
  if (!id) return null;
  const english = englishSectionLabel(id) ?? fallback;
  return english ? t(english) : null;
}

/** 分区的英文原名，供需要与英文比较的地方使用。 */
export function sectionEnglishLabel(id: string): string | null {
  return englishSectionLabel(id);
}

/** 分组名（`Priority`、`Snoozed`、`Done`、`Shipping`、`Archived`）的显示文本。 */
export function groupLabel(english: string): string {
  return t(english);
}

/** 供 `InboxSectionId` 类型收窄的分区名，语义同 `sectionLabel`。 */
export function sectionLabelOf(id: InboxSectionId): string {
  return sectionLabel(id);
}
