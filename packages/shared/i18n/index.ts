/**
 * 服务端 / CLI 的翻译接缝（P3）。
 *
 * 浏览器侧用 cookie（`plannotator-locale`）记语言；服务器没有 cookie，所以
 * 读 `~/.plannotator/config.json` 的 `uiLocale`（`plannotator-locale` 同步过去
 * 的同一个值，见 packages/ui/config/settings.ts 的 uiLocale）。
 *
 * 与 packages/ui/utils/i18n.ts 的差别：
 *   - 这里没有 DOM，也没有 React，只做「英文原文 → 译文」查表；
 *   - 语言是**显式传入**的（`t(text, locale)`），不是模块级可变状态：一个进程
 *     可能同时给不同语言的请求打印消息，隐式全局会让东西串味；
 *   - 不注入语言时逐字节返回英文，任何既有 CLI 测试与脚本行为不变。
 *
 * 不翻译：`--help` 与用法文本、hook JSON 字段、日志前缀、命令名与路径。
 */
import { serverZhCN } from './zh-CN';

export type ServerLocale = 'en' | 'zh-CN';

/** 各语言的服务端字典；'en' 没有字典（直接返回原文）。 */
export const SERVER_TRANSLATIONS: Record<Exclude<ServerLocale, 'en'>, Record<string, string>> = {
  'zh-CN': serverZhCN,
};

/** 把任意值解析成合法语言（非法值回退英文）。 */
export function resolveServerLocale(raw: unknown): ServerLocale {
  return raw === 'zh-CN' ? 'zh-CN' : 'en';
}

/** `{name}` 插值；未提供的占位符原样保留。 */
function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

/**
 * 查 `text` 在当前语言下的译文。语言为英文、字典无该键或译文为空白时，
 * 原样返回英文——与浏览器侧 `t()` 的缺省行为一致。
 */
export function serverT(
  locale: ServerLocale,
  text: string,
  params?: Record<string, string | number>,
): string {
  if (locale === 'en') return interpolate(text, params);
  const translated = SERVER_TRANSLATIONS[locale]?.[text];
  const chosen = typeof translated === 'string' && translated.trim() !== '' ? translated : text;
  return interpolate(chosen, params);
}

/**
 * 把一组英文行按语言翻译后拼接。行尾已有 `\n` 的按行翻译，空行原样保留：
 * 便于把现有的 `[...].join("\n")` 长文案逐行过一遍，而不必拆成单个键。
 */
export function serverTLines(locale: ServerLocale, lines: readonly string[]): string {
  return lines.map((line) => (line === '' ? line : serverT(locale, line))).join('\n');
}

// ---------------------------------------------------------------------------
// 模板键匹配
//
// 有些句子在共享包里用运行期值拼出来（命令路径、智能体名、仓库名……），字典
// 里存不下整句原文，于是把带 `{name}` 的模板键当作正则来匹配：
//   `{agent} is not installed: \`{command}\` is not on PATH.`
// 每个占位符对应一个独立的惰性捕获组，匹配到的原值按同名填回译文。
// 与网页端 `packages/ui/utils/domTranslate.ts` 的模板规则同一套限制：去掉占位符
// 后的固定文字少于 4 个字符、或不含连续两个字母的键不参与，避免误伤短句。
// ---------------------------------------------------------------------------

interface TemplateRule {
  re: RegExp;
  /** 占位符名 → 捕获组下标（从 1 开始）；同名只取首次出现。 */
  names: { name: string; group: number }[];
  value: string;
  weight: number;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildTemplateRules(dict: Record<string, string>): TemplateRule[] {
  const out: TemplateRule[] = [];
  for (const [key, rawValue] of Object.entries(dict)) {
    if (!key.includes('{')) continue;
    const value = typeof rawValue === 'string' ? rawValue : '';
    if (value.trim() === '' || value === key) continue;
    const literal = key.replace(/\{\w+\}/g, '');
    if (literal.length < 4 || !/[A-Za-z]{2}/.test(literal)) continue;
    const names: { name: string; group: number }[] = [];
    let groups = 0;
    let src = '^';
    let index = 0;
    for (const m of key.matchAll(/\{(\w+)\}/g)) {
      const start = m.index ?? 0;
      src += escapeRegExp(key.slice(index, start));
      const name = m[1]!;
      groups += 1;
      if (!names.some((n) => n.name === name)) names.push({ name, group: groups });
      src += '(.+?)';
      index = start + m[0].length;
    }
    src += `${escapeRegExp(key.slice(index))}$`;
    try {
      out.push({ re: new RegExp(src), names, value, weight: literal.length });
    } catch {
      // 正则非法（正常字典不会发生）：该键不参与模板匹配
    }
  }
  return out.sort((a, b) => b.weight - a.weight);
}

let cachedTemplateDict: Record<string, string> | null = null;
let cachedTemplateRules: TemplateRule[] = [];

/**
 * 用模板键匹配 `text`（整句里带运行期值时的兜底）。精确键应先用 `serverT` 查过。
 * 未命中返回 `undefined`。
 */
export function serverTTemplate(locale: ServerLocale, text: string): string | undefined {
  if (locale === 'en') return undefined;
  const dict = SERVER_TRANSLATIONS[locale];
  if (!dict) return undefined;
  if (dict !== cachedTemplateDict) {
    cachedTemplateDict = dict;
    cachedTemplateRules = buildTemplateRules(dict);
  }
  const collapsed = text.replace(/\s+/g, ' ').trim();
  for (const rule of cachedTemplateRules) {
    const m = rule.re.exec(collapsed);
    if (!m) continue;
    let out = rule.value;
    for (const { name, group } of rule.names) out = out.split(`{${name}}`).join(m[group] ?? '');
    return out;
  }
  return undefined;
}
