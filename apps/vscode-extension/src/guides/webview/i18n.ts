/**
 * Guides webview（home / generating / answer 三个视图）的中文接缝（P4）。
 *
 * webview 没有 vscode 模块，语言从宿主写进文档的 `<html lang>` 取（宿主按
 * VS Code 的显示语言写 `zh-CN` 或 `en`）。字典与宿主侧、网页端共用
 * `@plannotator/shared/i18n` 里的服务端字典。
 *
 * 英文下 `wt()` 逐字节返回英文（含参数插值）；不翻译发给智能体的文本与协议字段。
 */
import { serverT, serverTTemplate, type ServerLocale } from "@plannotator/shared/i18n";

/** 当前 webview 界面语言：文档 `<html lang>` 以 zh 开头时用简体中文。 */
export function webviewLocale(): ServerLocale {
  const lang = typeof document !== "undefined" ? (document.documentElement.lang ?? "") : "";
  return lang.toLowerCase().startsWith("zh") ? "zh-CN" : "en";
}

/** 查 webview 文案的译文；`params` 填 `{name}` 占位符，精确键未命中时试模板键。 */
export function wt(text: string, params?: Record<string, string | number>): string {
  const locale = webviewLocale();
  const exact = serverT(locale, text, params);
  if (exact !== text || locale === "en") return exact;
  return serverTTemplate(locale, text) ?? exact;
}
