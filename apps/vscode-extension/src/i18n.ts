/**
 * 扩展宿主侧（Node）的中文接缝（P4）。
 *
 * 语言跟随 VS Code 自身的显示语言（`vscode.env.language`，如 `zh-cn`），与
 * `package.nls.zh-cn.json` / `package.nls.json` 用的是同一个信号；扩展不读
 * Plannotator 自己的设置（那是网页端的语言选择）。
 *
 * 文案键仍是英文原文，译文在 `packages/shared/i18n/zh-CN-vscode.ts`（并入共享的
 * 服务端字典）。英文下 `et()` 逐字节返回英文，既有测试不变。
 *
 * 精确键没有命中时按模板键匹配（整句里带运行期值，如 `@plannotator/acp-client`
 * 拼出的安装提示），逻辑在 `@plannotator/shared/i18n` 的 `serverTTemplate`。
 *
 * 不翻译：发给智能体的提示词与协议文本、日志、命令 id、路径与 URL。
 */
import * as vscode from "vscode";
import { serverT, serverTTemplate, type ServerLocale } from "@plannotator/shared/i18n";

/** 当前扩展界面语言：VS Code 显示语言为中文时用简体中文，其余为英文。 */
export function extensionLocale(): ServerLocale {
  const language = (vscode.env.language ?? "").toLowerCase();
  return language.startsWith("zh") ? "zh-CN" : "en";
}

/** webview 的 `<html lang>`：中文为 `zh-CN`，其余为 `en`（webview 脚本据此选字典）。 */
export function htmlLang(): "zh-CN" | "en" {
  return extensionLocale() === "zh-CN" ? "zh-CN" : "en";
}

/**
 * 查宿主侧文案的译文；`params` 填 `{name}` 占位符。
 * 精确键没有命中时按模板键匹配（整句里带运行期值时）。
 */
export function et(text: string, params?: Record<string, string | number>): string {
  const locale = extensionLocale();
  const exact = serverT(locale, text, params);
  if (exact !== text || locale === "en") return exact;
  return serverTTemplate(locale, text) ?? exact;
}
