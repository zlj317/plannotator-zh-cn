/**
 * Build-time Chinese copy of the marketing pages in `ZH_ROUTES`.
 *
 * After Astro writes the English site, every covered page is read once more,
 * its visible text and translatable attributes are looked up in `zhCN`
 * (exact key, then template key for sentences with `{params}`), internal links
 * to covered pages gain the `/zh` prefix, `<html lang>` becomes `zh-CN`, and
 * the dictionary is injected for the inline demos' runtime strings (`__t`).
 * Pages whose English text is not in the dictionary keep that text as it was.
 *
 * The English pages are never modified: `/zh/` is a second static copy.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { zhCN } from '../i18n/zh-CN.ts';
import { isZhRoute } from './zh-routes.ts';

const SKIP_TAGS = new Set(['script', 'style', 'code', 'pre', 'svg', 'textarea', 'kbd']);
const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const TRANSLATABLE_ATTRS = new Set(['title', 'aria-label', 'placeholder', 'alt', 'data-tooltip', 'data-tip', 'data-lightbox-alt']);

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', minus: '−',
  bull: '•', rarr: '→', larr: '←', times: '×', copy: '©', reg: '®', trade: '™', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', middot: '·', check: '✓',
};

/** Decode the HTML entities the built pages carry before looking a string up. */
export function decodeEntities(value: string): string {
  return value.replace(/&(#[xX]?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);/g, (match, name: string) => {
    if (name.startsWith('#')) {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[name] ?? match;
  });
}

function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(value: string): string {
  return escapeText(value).replace(/"/g, '&quot;');
}

interface TemplateRule {
  re: RegExp;
  names: { name: string; group: number }[];
  value: string;
  weight: number;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildTemplateRules(dict: Record<string, string>): TemplateRule[] {
  const rules: TemplateRule[] = [];
  for (const [key, value] of Object.entries(dict)) {
    if (!/\{[A-Za-z_][A-Za-z0-9_]*\}/.test(key)) continue;
    const names: { name: string; group: number }[] = [];
    let source = '';
    let literal = '';
    let last = 0;
    for (const match of key.matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g)) {
      const before = key.slice(last, match.index);
      literal += before;
      source += escapeRegExp(before);
      const name = match[1];
      let entry = names.find((n) => n.name === name);
      if (!entry) {
        entry = { name, group: names.length + 1 };
        names.push(entry);
      }
      source += `(.+?)`;
      last = (match.index ?? 0) + match[0].length;
    }
    literal += key.slice(last);
    source += escapeRegExp(key.slice(last));
    const literalLength = literal.replace(/\s+/g, '').length;
    if (literalLength < 4 || !/[A-Za-z]{2}/.test(literal)) continue;
    rules.push({ re: new RegExp(`^${source}$`), names, value, weight: literalLength });
  }
  return rules.sort((a, b) => b.weight - a.weight);
}

let cachedRules: TemplateRule[] | null = null;

function lookup(text: string): string | undefined {
  if (Object.prototype.hasOwnProperty.call(zhCN, text)) return zhCN[text];
  cachedRules ??= buildTemplateRules(zhCN);
  for (const rule of cachedRules) {
    const match = rule.re.exec(text);
    if (!match) continue;
    let out = rule.value;
    for (const { name, group } of rule.names) {
      out = out.replace(new RegExp(`\\{${name}\\}`, 'g'), match[group] ?? `{${name}}`);
    }
    return out;
  }
  return undefined;
}

/** A text node's text, keeping its outer whitespace so inline elements stay apart. */
function translateText(raw: string): string {
  const parts = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
  if (!parts) return raw;
  const [, lead, core, trail] = parts;
  if (!core || !/[A-Za-z]/.test(core)) return raw;
  const key = decodeEntities(core).replace(/\s+/g, ' ');
  const hit = lookup(key);
  if (hit === undefined) return raw;
  return `${lead}${escapeText(hit)}${trail}`;
}

function translateAttr(value: string): string {
  if (!/[A-Za-z]/.test(value)) return value;
  const key = decodeEntities(value).replace(/\s+/g, ' ');
  return lookup(key) ?? value;
}

function rewriteHref(value: string): string {
  if (!value.startsWith('/') || value.startsWith('//') || value === '/zh' || value.startsWith('/zh/')) return value;
  const parts = /^([^?#]*)([?#][\s\S]*)?$/.exec(value);
  if (!parts) return value;
  const [, path, suffix = ''] = parts;
  if (!isZhRoute(path)) return value;
  return `/zh${path}${suffix}`;
}

/** The inline demos read their runtime strings through `window.__t`; the zh pages inject the dictionary. */
function injectDictionary(html: string): string {
  const json = JSON.stringify(zhCN).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return html.replace('</head>', `<script>window.__SITE_ZH__=${json};</script></head>`);
}

/** On a zh page the language link goes back to the English page and reads "English". */
function flipLangSwitch(html: string): string {
  return html.replace(/<a\b([^>]*\bdata-lang-switch\b[^>]*)>([\s\S]*?)<\/a>/, (_match, attrs: string) => {
    const rewritten = attrs.replace(/\bhref="\/zh([^"]*)"/, (_m, rest: string) => `href="${rest || '/'}"`);
    return `<a${rewritten}>English</a>`;
  });
}

const TOKEN_RE = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<!DOCTYPE[^>]*>|<\/?([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+)/g;

/** Translate one built HTML page into its Chinese copy. English input is not touched. */
export function translateHtml(html: string): string {
  let stack: string[] = [];
  let skipDepth = 0;

  const out = html.replace(TOKEN_RE, (full, tag: string | undefined, rawAttrs: string | undefined, text: string | undefined) => {
    if (tag === undefined) {
      if (text === undefined) return full;
      return skipDepth > 0 ? full : translateText(text);
    }
    const lower = tag.toLowerCase();
    const closing = full.startsWith('</');
    const selfClose = full.endsWith('/>') || VOID_TAGS.has(lower);
    if (!closing && !selfClose) {
      stack.push(lower);
      if (SKIP_TAGS.has(lower)) skipDepth++;
    } else if (closing) {
      const index = stack.lastIndexOf(lower);
      if (index >= 0) {
        for (let i = stack.length - 1; i >= index; i--) if (SKIP_TAGS.has(stack[i])) skipDepth--;
        stack = stack.slice(0, index);
      }
    }
    if (closing || skipDepth > 0) return full;

    let attrsOut = rawAttrs ?? '';
    let selfSlash = '';
    if (!closing && attrsOut.endsWith('/')) {
      attrsOut = attrsOut.slice(0, -1);
      selfSlash = '/';
    }
    if (lower === 'html') attrsOut = attrsOut.replace(/\blang="[^"]*"/, 'lang="zh-CN"');

    const isDescriptionMeta = lower === 'meta' && /\b(?:name|property)="(?:description|og:description|twitter:description)"/.test(attrsOut);

    attrsOut = attrsOut.replace(/([a-zA-Z_:@][-a-zA-Z0-9_:.@]*)(=")([^"]*)(")/g, (match, name: string, _eq: string, value: string) => {
      if (name === 'href') {
        const next = rewriteHref(value);
        return next === value ? match : `${name}="${next}"`;
      }
      if (TRANSLATABLE_ATTRS.has(name) || (isDescriptionMeta && name === 'content')) {
        const next = translateAttr(value);
        return next === value ? match : `${name}="${escapeAttr(next)}"`;
      }
      return match;
    });

    return `<${closing ? '/' : ''}${tag}${attrsOut}${selfSlash}>`;
  });

  return flipLangSwitch(injectDictionary(out));
}

function routeOf(relativePath: string): string {
  if (relativePath === 'index.html') return '/';
  return `/${relativePath.replace(/index\.html$/, '')}`;
}

/** Write the Chinese copy of every covered page under `<outDir>/zh/`. Returns the written paths. */
export function writeZhSite(outDir: string): string[] {
  const written: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (dir === outDir && entry.name === 'zh') continue;
        walk(full);
        continue;
      }
      if (entry.name !== 'index.html') continue;
      const rel = relative(outDir, full).split(sep).join('/');
      const route = routeOf(rel);
      if (!isZhRoute(route)) continue;
      const zh = translateHtml(readFileSync(full, 'utf8'));
      const dest = join(outDir, 'zh', rel);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, zh, 'utf8');
      written.push(`/zh${route}`);
    }
  };
  walk(outDir);
  return written.sort();
}
