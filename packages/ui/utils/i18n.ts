/**
 * i18n 接缝 — 英文键翻译字典（module-level seam，与 globalCommentLabels 同一模式）。
 *
 * 用法：组件里把用户可见英文文案包成 t('Approve')；
 * 字典（键 = 原文英文、值 = 译文）由宿主应用在启动时通过
 * configurePlannotatorUI({ translations }) 注入。
 *
 * 缺省行为：不注入任何字典时 t() 原样返回英文——不注入的宿主
 * （含 Workspaces）渲染结果与接缝加入前逐字节相同；测试也全部
 * 保持英文断言，不受影响。
 *
 * 不应翻译的文本：发给智能体的反馈导出、agent-facing 指令文本、
 * console 输出、数据 ID —— 这些一律不经过 t()。
 */

/** 当前注入的字典：键为原文英文，值为译文。 */
let dict: Record<string, string> = {};

/**
 * DOM 安全网的开关：Plannotator 自己的中文应用置 true；其他宿主（含
 * Workspaces）即使传入字典也可关闭，保持原有 DOM 完全不变。
 */
let domTranslationEnabled = false;

/** 注入翻译字典（null/undefined 清空，回到英文缺省）。重复调用整体替换。 */
export function setTranslations(next: Record<string, string> | null | undefined): void {
  dict = next ? { ...next } : {};
}

/** 清空字典，恢复英文缺省（测试用）。 */
export function resetTranslations(): void {
  dict = {};
}

/** 把 `{name}` 占位符替换为参数值；未提供的占位符原样保留。 */
function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

/**
 * 查 `english` 的译文；字典未注入、无该键或译文为空白时原样返回英文。
 * `params` 用于模板插值：t('{n} files', { n })。
 */
export function t(english: string, params?: Record<string, string | number>): string {
  const translated = dict[english];
  const chosen = typeof translated === 'string' && translated.trim() !== '' ? translated : english;
  return interpolate(chosen, params);
}

/**
 * 是否在设置面板展示语言选择项（Settings → General）。默认 false：
 * 不注入字典的宿主（含 Workspaces）面板与接缝加入前逐字节相同。
 * Plannotator 自己的应用经 configurePlannotatorUI({ languageSetting: true })
 * 打开。与 copyShimmerOffered 同一模式（utils/copyShimmer）。
 */
let localeSwitchOffered = false;

export function setLocaleSwitchOffered(v: boolean): void {
  localeSwitchOffered = v;
}

export function resetLocaleSwitchOffered(): void {
  localeSwitchOffered = false;
}

export function getLocaleSwitchOffered(): boolean {
  return localeSwitchOffered;
}

/** 是否启用 DOM 文案安全网（仅中文应用开启）。 */
export function setDomTranslationEnabled(v: boolean): void {
  domTranslationEnabled = v;
}

export function getDomTranslationEnabled(): boolean {
  return domTranslationEnabled;
}

/** 供 domTranslate 读取当前字典（不复制对象，避免每帧分配）。 */
export function getTranslations(): Record<string, string> {
  return dict;
}
