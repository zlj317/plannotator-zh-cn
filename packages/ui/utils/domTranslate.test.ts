/**
 * DOM 翻译安全网：只翻精确匹配的界面短文案，跳过代码/正文/输入区。
 * 守护回归：不能把 Markdown 正文、代码或用户输入误翻。
 */
import { afterEach, describe, expect, test } from 'bun:test';
import { startDomTranslation, stopDomTranslation } from './domTranslate';

if (typeof document === 'undefined') {
  const { GlobalRegistrator } = await import('@happy-dom/global-registrator');
  GlobalRegistrator.register();
}

const hasDom = typeof document !== 'undefined';

afterEach(() => {
  stopDomTranslation();
  document.body.innerHTML = '';
});

describe.skipIf(!hasDom)('domTranslate', () => {
  test('翻译按钮、标题与 placeholder，但保留代码和正文', async () => {
    document.body.innerHTML = `
      <div>
        <button id="b">Approve</button>
        <span title="Close">Close</span>
        <input placeholder="Search comments..." />
        <pre><code>Approve this literal code</code></pre>
        <div class="markdown-body">Approve this document body</div>
        <textarea>Approve my draft</textarea>
      </div>`;
    startDomTranslation(() => ({
      Approve: '批准',
      Close: '关闭',
      'Search comments...': '搜索评论...',
    }));
    // 首屏扫描在 requestAnimationFrame 中执行
    await new Promise((r) => setTimeout(r, 40));

    expect(document.querySelector('#b')!.textContent).toBe('批准');
    expect(document.querySelector('span')!.getAttribute('title')).toBe('关闭');
    expect(document.querySelector('input')!.getAttribute('placeholder')).toBe('搜索评论...');
    expect(document.querySelector('code')!.textContent).toBe('Approve this literal code');
    expect(document.querySelector('.markdown-body')!.textContent).toBe('Approve this document body');
    expect(document.querySelector('textarea')!.textContent).toBe('Approve my draft');
  });

  test('后插入的 Toast/菜单也会被翻译', async () => {
    document.body.innerHTML = '<div id="host"></div>';
    startDomTranslation(() => ({ Undo: '撤销' }));
    const host = document.querySelector('#host')!;
    const btn = document.createElement('button');
    btn.textContent = 'Undo';
    host.appendChild(btn);
    await new Promise((r) => setTimeout(r, 60));
    expect(btn.textContent).toBe('撤销');
  });

  test('带插值的整句走模板键匹配，参数保持原样', async () => {
    document.body.innerHTML = `
      <div>
        <h2 id="h">Delete the Claude Code session?</h2>
        <span id="s" aria-label="Open Harbor settings">Open Harbor settings</span>
        <p id="n">3 messages</p>
      </div>`;
    startDomTranslation(() => ({
      'Delete the {kind} session?': '删除 {kind} 会话？',
      'Open {name} settings': '打开 {name} 设置',
      '{n} messages': '{n} 条消息',
    }));
    await new Promise((r) => setTimeout(r, 60));

    expect(document.querySelector('#h')!.textContent).toBe('删除 Claude Code 会话？');
    expect(document.querySelector('#s')!.getAttribute('aria-label')).toBe('打开 Harbor 设置');
    expect(document.querySelector('#s')!.textContent).toBe('打开 Harbor 设置');
    expect(document.querySelector('#n')!.textContent).toBe('3 条消息');
  });

  test('同名占位符各自独立捕获，译文取首个值', async () => {
    document.body.innerHTML = '<div><span id="u">3 uncommitted files</span><span id="v">1 uncommitted file</span></div>';
    startDomTranslation(() => ({
      '{p} uncommitted file{p}': '{p} 个未提交文件',
      '1 uncommitted file': '1 个未提交文件',
    }));
    await new Promise((r) => setTimeout(r, 60));

    expect(document.querySelector('#u')!.textContent).toBe('3 个未提交文件');
    expect(document.querySelector('#v')!.textContent).toBe('1 个未提交文件');
  });

  test('模板不覆盖精确键，也不吞结构模板与正文', async () => {
    document.body.innerHTML = `
      <div>
        <button id="exact">Open the side panel</button>
        <span id="struct">step 2</span>
        <div class="markdown-body" id="body">Delete the Claude Code session?</div>
      </div>`;
    startDomTranslation(() => ({
      'Open the side panel': '打开侧边面板',
      'Open {name}': '打开 {name}',
      '{step}{comments}': '{step}{comments}',
      'Delete the {kind} session?': '删除 {kind} 会话？',
    }));
    await new Promise((r) => setTimeout(r, 60));

    expect(document.querySelector('#exact')!.textContent).toBe('打开侧边面板');
    expect(document.querySelector('#struct')!.textContent).toBe('step 2');
    expect(document.querySelector('#body')!.textContent).toBe('Delete the Claude Code session?');
  });
});
