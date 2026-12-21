/**
 * 中文化覆盖盘点（临时工具）。
 *
 * 只从 JSX 文本节点与界面属性取候选（几乎必然是 UI 文案），丢代码噪声，
 * 按所属包分组统计“尚未进词典”的条数，并把候选导出为 JSON 供批量补词典。
 *
 * 用法：
 *   bun scripts/zljian-scan.ts            # 分组统计
 *   bun scripts/zljian-scan.ts --json     # 输出 { pkg: { text: {files,count} } }
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dir, '..');

// 每个包**运行时**真正生效的字典。入口注入的是合并结果，不是单包词典：
// `apps/inbox/index.tsx` 注入 `{ ...UI_TRANSLATIONS['zh-CN'], ...inboxZhCN }`，
// 其余入口注入 ui + 自己的包。只按单包词典统计会把“ui 已经有、本包不需要重复”
// 的词判成未覆盖（如 "Try again" 在 ui 里），数字虚高。所以这里按合并集算。
const UI_DICTS = ['packages/ui/i18n/zh-CN.ts'];
const PKG_DICTS: Record<string, string[]> = {
  ui: UI_DICTS,
  editor: [...UI_DICTS, 'packages/editor/i18n/zh-CN.ts'],
  'review-editor': [...UI_DICTS, 'packages/review-editor/i18n/zh-CN.ts'],
  inbox: [...UI_DICTS, 'packages/inbox/i18n/zh-CN.ts', 'packages/inbox/i18n/zh-CN-rows-extra.ts'],
  // 四个应用的入口文件，与对应包注入同一份合并字典。
  'app-entry': [...UI_DICTS, 'packages/inbox/i18n/zh-CN.ts', 'packages/inbox/i18n/zh-CN-rows-extra.ts'],
};

/** 每份词典自身有多少键（重复计数前），并给出合并后的大小。 */
async function loadKeys(files: string[]): Promise<Set<string>> {
  const set = new Set<string>();
  for (const rel of files) {
    const full = join(ROOT, rel);
    if (!existsSync(full)) continue;
    try {
      const mod: Record<string, unknown> = await import(full);
      for (const value of Object.values(mod)) {
        if (value && typeof value === 'object') for (const k of Object.keys(value)) set.add(k);
      }
    } catch (error) {
      console.error(`! ${rel}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return set;
}

const dicts: Record<string, Set<string>> = {};
for (const [pkg, files] of Object.entries(PKG_DICTS)) dicts[pkg] = await loadKeys(files);

/** 文件 → 所属包。 */
const PKG_RULES: [RegExp, string][] = [
  [/^packages\/ui\//, 'ui'],
  [/^packages\/editor\//, 'editor'],
  [/^packages\/review-editor\//, 'review-editor'],
  [/^packages\/inbox\//, 'inbox'],
  [/^apps\/(review|hook|portal|inbox)\//, 'app-entry'],
];

function pkgOf(rel: string): string | null {
  for (const [re, pkg] of PKG_RULES) if (re.test(rel)) return pkg;
  return null;
}

const SKIP_DIR = /(^|\/)(node_modules|dist|dist-release|\.git)(\/|$)/;

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (SKIP_DIR.test(full.replace(/\\/g, '/'))) continue;
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(tsx|ts)$/.test(entry) && !/\.test\.(tsx|ts)$/.test(entry)) out.push(full);
  }
  return out;
}

/** 明显不是文案的精确词。 */
const DROP_EXACT = new Set([
  'Promise', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'TEXTAREA', 'INPUT', 'COMMENT', 'DIV',
  'SPAN', 'BUTTON', 'VIDEO', 'AUDIO', 'IMAGE', 'JSON', 'HTML', 'API', 'URL', 'ID', 'OK', 'GET', 'POST',
  'PUT', 'DELETE', 'PATCH', 'HEAD', 'Svg', 'SVG', 'PDF', 'MD', 'CSS', 'TSX', 'TS',
]);

function bad(text: string): boolean {
  if (text.length < 2 || text.length > 200) return true;
  if (!/[A-Za-z]/.test(text)) return true;
  if (DROP_EXACT.has(text)) return true;
  if (/[{}<>`]|=>|\$\{/.test(text)) return true;
  if (/^[Mm][\d\s.MmLlHhVvCcSsQqTtAaZz-]{6,}$/.test(text)) return true;
  if (/^(Content-Type|Accept|Authorization|Bearer|text\/|application\/)/.test(text)) return true;
  if (/^[a-z]+[A-Z]\w*$/.test(text)) return true;
  if (/^[A-Z][a-z]+[A-Z]\w*$/.test(text)) return true;
  if (/^[A-Za-z]+(\+[A-Za-z]+)+$/.test(text)) return true;
  if (/^[a-z0-9]+(-[a-z0-9]+)+$/.test(text)) return true;
  if (/\.(tsx?|jsx?|css|json|md|html|svg|png|webp)$/.test(text)) return true;
  if (/^[\d\s.%:-]+$/.test(text)) return true;
  if (/^[@#$][\w-]+$/.test(text)) return true;
  return false;
}

interface Bucket {
  text: string;
  count: number;
  files: Set<string>;
}
const buckets: Record<string, Map<string, Bucket>> = {};

function add(pkg: string, raw: string, file: string): void {
  const text = raw.trim().replace(/\s+/g, ' ');
  if (bad(text)) return;
  if (dicts[pkg]?.has(text)) return;
  const map = (buckets[pkg] ??= new Map());
  const hit = map.get(text) ?? { text, count: 0, files: new Set<string>() };
  hit.count += 1;
  hit.files.add(file);
  map.set(text, hit);
}

for (const target of ['packages', 'apps/review', 'apps/hook', 'apps/portal', 'apps/inbox']) {
  for (const file of walk(join(ROOT, target))) {
    const rel = relative(ROOT, file).replace(/\\/g, '/');
    const pkg = pkgOf(rel);
    if (!pkg) continue;
    const source = readFileSync(file, 'utf8');
    // JSX 文本节点（单行）。排除 {} 与换行，几乎不会误吞代码。
    for (const m of source.matchAll(/>\s*([A-Za-z][^<>{}\n]{1,180}?)\s*</g)) add(pkg, m[1], rel);
    // JSX 折行的整段文案。JSX 把换行折成一个空格，DOM 里就是一整句；
    // 只认以大写字母开头、不含 {};= 的长文本，才不会把 `=>` 之类的代码当成文案。
    for (const m of source.matchAll(/>\s*([A-Z][^<>{};=]{24,400}?)\s*</g)) add(pkg, m[1], rel);
    // 界面属性
    for (const m of source.matchAll(/(?:title|placeholder|aria-label|alt|data-tooltip|label)\s*=\s*["']([^"']{2,180})["']/g)) add(pkg, m[1], rel);
  }
}

const out: Record<string, { total: number; files: number; items: { text: string; count: number; files: string[] }[] }> = {};
for (const [pkg, map] of Object.entries(buckets)) {
  const items = [...map.values()]
    .map((b) => ({ text: b.text, count: b.count, files: [...b.files] }))
    .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));
  const files = new Set<string>();
  for (const item of items) for (const f of item.files) files.add(f);
  out[pkg] = { total: items.length, files: files.size, items };
}

if (process.argv.includes('--json')) {
  const target = join(ROOT, 'scripts/.zljian-candidates.json');
  writeFileSync(target, JSON.stringify(out, null, 2), 'utf8');
  console.log(`已写入 ${target}`);
} else {
  console.log('包名            词典键   未覆盖候选   涉及文件');
  for (const [pkg, data] of Object.entries(out)) {
    console.log(`${pkg.padEnd(15)} ${String(dicts[pkg]?.size ?? 0).padStart(6)} ${String(data.total).padStart(11)} ${String(data.files).padStart(9)}`);
  }
  const total = Object.values(out).reduce((a, b) => a + b.total, 0);
  console.log(`合计候选: ${total}`);
  for (const [pkg, data] of Object.entries(out)) {
    console.log(`\n—— ${pkg} Top 25 ——`);
    for (const item of data.items.slice(0, 25)) console.log(`${String(item.count).padStart(3)} ${item.text}`);
  }
}
