import { describe, expect, test } from 'bun:test';
import { decodeEntities, translateHtml } from './src/lib/zh-site';

// The /zh/ pages are a build-time copy of covered pages (src/lib/zh-site.ts).
// These guard the rules the copy depends on: English is never rewritten in
// place, untranslated text stays English, links stay inside the copy.
describe('marketing Chinese copy (lib/zh-site)', () => {
  test('keeps text that is not in the dictionary, and everything in code, pre and script', () => {
    const html = '<html lang="en"><head><title>Plannotator</title></head><body><p>Not in the dictionary</p><pre>Docs</pre><code>Docs</code><script>var s = "Docs";</script></body></html>';
    const out = translateHtml(html);
    expect(out).toContain('<p>Not in the dictionary</p>');
    expect(out).toContain('<pre>Docs</pre>');
    expect(out).toContain('<code>Docs</code>');
    expect(out).toContain('var s = "Docs";');
    expect(out).toContain('<html lang="zh-CN">');
  });

  test('translates visible text and the translatable attributes', () => {
    const out = translateHtml('<html lang="en"><body><a title="Copy code" href="https://example.com">Docs</a><img alt="Screenshot"></body></html>');
    expect(out).toContain('title="复制代码"');
    expect(out).toContain('>文档<');
    expect(out).toContain('alt="截图"');
  });

  test('points links at covered routes into /zh, and leaves other links alone', () => {
    const html = '<html lang="en"><body><a href="/code-review/">x</a><a href="/code-review/?a=1#b">y</a><a href="/inbox/">z</a><a href="https://example.com">w</a></body></html>';
    const out = translateHtml(html);
    expect(out).toContain('href="/zh/code-review/"');
    expect(out).toContain('href="/zh/code-review/?a=1#b"');
    expect(out).toContain('href="/inbox/"');
    expect(out).toContain('href="https://example.com"');
  });

  test('the language switch on a zh page goes back to the English page', () => {
    const out = translateHtml('<html lang="en"><body><a href="/zh/code-review/" data-lang-switch>中文</a></body></html>');
    expect(out).toContain('<a href="/code-review/" data-lang-switch>English</a>');
  });

  test('matches template keys for sentences with values filled in at build time', () => {
    const out = translateHtml('<html lang="en"><head><meta name="description" content="x"></head><body><button aria-label="Copy /reload-plugins">x</button></body></html>');
    expect(out).toContain('aria-label="复制 /reload-plugins"');
  });

  test('injects the dictionary so the inline demos can translate their runtime strings', () => {
    const out = translateHtml('<html lang="en"><head></head><body></body></html>');
    expect(out).toContain('<script>window.__SITE_ZH__={');
    expect(out).toContain('"Copy code":"复制代码"');
    expect(out).toContain('</script></head>');
  });

  test('decodeEntities reads the entities the built pages carry', () => {
    expect(decodeEntities('Settings &rarr; Agents &#8212; &amp; &#x2019;')).toBe('Settings → Agents — & ’');
  });
});
