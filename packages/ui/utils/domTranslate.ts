/**
 * DOM 文案翻译安全网（仅在注入非空词典的浏览器环境运行）。
 *
 * 背景：仓库里仍有大量组件直接写英文，没有逐处包 t()。逐文件改造数百个
 * 组件风险高、易漏。本模块在 DOM 层做“精确词典替换”：
 *   - 只替换与词典英文键完全一致（合并连续空白后）的短 UI 文本节点；
 *   - 只翻译 title / aria-label / placeholder / alt 等界面属性；
 *   - 明确跳过代码、Diff、Markdown 正文、输入框、编辑器、iframe、用户内容；
 *   - 使用 MutationObserver 覆盖后渲染的弹窗、Toast、异步面板；
 *   - 不改变任何 React 结构、业务数据、请求参数或发给智能体的文本。
 *
 * 这是补充手段：已接 t() 的组件在渲染期就会翻译；本模块负责漏网之鱼。
 */

/** 跳过的元素：代码 / 正文 / 编辑器 / 用户输入 / 图表与 Diff 内容。 */
const SKIP_SELECTOR = [
  'script', 'style', 'noscript', 'template',
  'code', 'pre', 'kbd', 'samp',
  '[contenteditable="true"]', '[contenteditable=""]',
  '.cm-editor', '.cm-content', '.CodeMirror',
  '.shiki', '.token', '.diff', '.diff-view', '[data-diff]',
  '.markdown-body', '.markdown-preview', '.markdown', '.prose',
  '.plan-content', '.document-content', '[data-document-content]',
  '.html-embed', 'iframe', 'canvas', 'svg',
].join(',');

/** 文本节点额外跳过：textarea 草稿不能翻；option 属于界面文案，允许翻译。 */
const TEXT_SKIP_SELECTOR = `${SKIP_SELECTOR}, textarea, input`;

/** 需要翻译的属性。 */
const TRANSLATABLE_ATTRS = new Set(['title', 'aria-label', 'placeholder', 'alt', 'data-tooltip']);

/** 文本节点长度上限：超过的多半是用户正文/日志，不做 DOM 层翻译。 */
const MAX_TEXT_LENGTH = 240;

let observer: MutationObserver | null = null;
let scheduled = false;
let getDict: (() => Record<string, string>) | null = null;
/** 同一帧内累积的新增节点，避免后续批次被 scheduled 标志丢弃。 */
let pendingNodes: Node[] = [];

/** 统一空白；词典键通常也是单行英文。 */
function collapse(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * 模板键（含 `{param}` 占位符）的正则规则。
 * 组件里直接写的英文句往往带插值，例如 `<h2>Delete the {kind} session?</h2>`，
 * React 会把它拆成三个文本节点，整句永远匹配不上精确词典。这里把词典里
 * 已有的模板键（`t()` 用的那批）编译成锚定正则，整句带参数也能命中。
 */
interface TemplateRule {
  re: RegExp;
  /** 占位符名 → 捕获组下标（从 1 开始）；同名的多个占位符取首次出现。 */
  names: { name: string; group: number }[];
  value: string;
  /** 固定文字长度，越长越优先，避免短模板抢走长句。 */
  weight: number;
}

let lastTemplateDict: Record<string, string> | null = null;
let templateRules: TemplateRule[] = [];

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildTemplateRules(dict: Record<string, string>): TemplateRule[] {
  const out: TemplateRule[] = [];
  for (const [key, rawValue] of Object.entries(dict)) {
    if (!key.includes('{')) continue;
    const value = typeof rawValue === 'string' ? rawValue : '';
    if (value.trim() === '' || value === key) continue;
    // 形如 `{step}{comments}` 的结构模板没有固定文字，不能拿来匹配任意节点。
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
      // 每个占位符独立捕获。同名（如 `{p} uncommitted file{p}`）不做反向引用：
      // 两处本来就可能是不同文本，译文里只取首次出现的那个值。
      groups += 1;
      if (!names.some((n) => n.name === name)) names.push({ name, group: groups });
      src += '(.+?)';
      index = start + m[0].length;
    }
    src += `${escapeRegExp(key.slice(index))}$`;
    try {
      out.push({ re: new RegExp(src), names, value, weight: literal.length });
    } catch {
      // 无法编译的键直接跳过，不影响其他词条。
    }
  }
  return out.sort((a, b) => b.weight - a.weight);
}

/** 用模板键匹配整句：命中则把捕获到的参数填回译文。 */
function templateLookup(key: string): string | undefined {
  const dict = getDict?.();
  if (!dict) return undefined;
  if (dict !== lastTemplateDict) {
    lastTemplateDict = dict;
    templateRules = buildTemplateRules(dict);
  }
  for (const rule of templateRules) {
    const m = rule.re.exec(key);
    if (!m) continue;
    let out = rule.value;
    for (const { name, group } of rule.names) {
      out = out.split(`{${name}}`).join(m[group] ?? '');
    }
    return out;
  }
  return undefined;
}

/**
 * 查词典；兼容源码 HTML 实体与真实 DOM 字符的差异：
 * &apos; 解码后可能是 ’，省略号可能是 … 或 ...。
 */
function lookup(raw: string): string | undefined {
  const dict = getDict?.();
  if (!dict) return undefined;
  const key = collapse(raw);
  if (!key) return undefined;
  // 含未插值模板占位符/路径/代码符号的节点不做 DOM 层替换，
  // 它们应由组件内 t(template, params) 处理，避免只替换半句。
  if (/\{[\w]+\}/.test(key) || /^[/\\]|^[A-Za-z]:\\/.test(key)) return undefined;
  const direct = dict[key];
  if (direct) return direct;
  // 只在字符层面做少量等价尝试，避免改变键语义。
  const variants = new Set<string>();
  if (key.includes("'")) variants.add(key.replace(/'/g, '’'));
  if (key.includes('’')) variants.add(key.replace(/’/g, "'"));
  if (key.includes('...')) variants.add(key.replace(/\.\.\./g, '…'));
  if (key.includes('…')) variants.add(key.replace(/…/g, '...'));
  for (const v of variants) {
    const hit = dict[v];
    if (hit) return hit;
  }
  // 精确查不到时再按模板匹配（整句带参数）；变体同样试一遍，兼容弯引号。
  const template = templateLookup(key);
  if (template) return template;
  for (const v of variants) {
    const hit = templateLookup(v);
    if (hit) return hit;
  }
  return undefined;
}

/** 节点是否位于“不要翻译文本”的区域。 */
function isSkipped(node: Node): boolean {
  const el = node.nodeType === Node.ELEMENT_NODE
    ? (node as Element)
    : node.parentElement;
  return !!el?.closest(TEXT_SKIP_SELECTOR);
}

/** 元素是否位于“整棵子树都不要碰”的区域（输入框不在此列，属性仍需翻译）。 */
function isSubtreeSkipped(el: Element): boolean {
  return !!el.closest(SKIP_SELECTOR);
}

/** 翻译一个元素的界面属性。 */
function translateAttributes(el: Element): void {
  for (const attr of TRANSLATABLE_ATTRS) {
    if (!el.hasAttribute(attr)) continue;
    const value = el.getAttribute(attr);
    if (!value || value.length > MAX_TEXT_LENGTH) continue;
    const translated = lookup(value);
    if (translated && translated !== value) el.setAttribute(attr, translated);
  }
}

/** 翻译一个文本节点；保留首尾空白，避免破坏布局间距。 */
function translateTextNode(node: Text): void {
  if (isSkipped(node)) return;
  const raw = node.nodeValue;
  if (!raw || raw.length > MAX_TEXT_LENGTH * 2) return;
  const translated = lookup(raw);
  if (!translated) return;
  const leading = raw.match(/^\s*/)?.[0] ?? '';
  const trailing = raw.match(/\s*$/)?.[0] ?? '';
  // raw 全空白时 lookup 已返回空；此处原文必然含非空白。
  const next = leading + translated + trailing;
  if (next !== raw) node.nodeValue = next;
}

/** 扫描一个节点及其子树。 */
function scan(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    if (!isSkipped(root)) translateTextNode(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;
  const el = root as Element;
  if (el.nodeType === Node.ELEMENT_NODE) {
    if (el.matches?.(SKIP_SELECTOR) || isSubtreeSkipped(el)) return;
    translateAttributes(el);
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode(node) {
      if (node.nodeType === Node.ELEMENT_NODE && (node as Element).matches?.(SKIP_SELECTOR)) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let current = walker.nextNode();
  while (current) {
    if (current.nodeType === Node.TEXT_NODE) translateTextNode(current as Text);
    else if (current.nodeType === Node.ELEMENT_NODE) translateAttributes(current as Element);
    current = walker.nextNode();
  }
}

/**
 * 合并短时间内的大量 DOM 变更，避免流式输出时频繁扫描。
 * 这里使用 setTimeout 而不是 requestAnimationFrame：无头浏览器、后台标签页
 * 或被系统暂停渲染的窗口可能长时间不派发动画帧，导致新弹窗一直停留在英文。
 * 定时器不依赖绘制节奏，同时仍能合并同一轮 React 更新产生的多条 mutation。
 */
function scheduleScan(nodes?: Node[]): void {
  if (nodes?.length) pendingNodes.push(...nodes);
  if (scheduled) return;
  scheduled = true;
  setTimeout(() => {
    scheduled = false;
    if (!observer) return;
    const nodes = pendingNodes;
    pendingNodes = [];
    if (nodes.length) for (const n of nodes) scan(n);
    else if (document.body) scan(document.body);
  }, 0);
}

/**
 * 启动（重复调用安全）。只在浏览器、字典非空时工作。
 * @param getDict 返回当前翻译字典的函数（i18n 模块内的 dict）。
 */
export function startDomTranslation(getDictFn: () => Record<string, string>): void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  getDict = getDictFn;
  if (observer) return;
  observer = new MutationObserver((mutations) => {
    const added: Node[] = [];
    for (const m of mutations) {
      if (m.type === 'characterData') {
        if (!isSkipped(m.target)) translateTextNode(m.target as Text);
      } else if (m.type === 'attributes') {
        if (m.target.nodeType === Node.ELEMENT_NODE && !isSubtreeSkipped(m.target as Element)) {
          translateAttributes(m.target as Element);
        }
      } else {
        for (const n of m.addedNodes) {
          if (n.nodeType === Node.ELEMENT_NODE || n.nodeType === Node.TEXT_NODE) added.push(n);
        }
      }
    }
    if (added.length) scheduleScan(added);
  });
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...TRANSLATABLE_ATTRS],
  });
  // 首屏可能已经渲染（例如配置在 mount 后注入），立即扫一次。
  scheduleScan([document.body]);
}

/** 停止观察（测试或清空字典时用；已替换的文案不主动还原，通常随后整页刷新）。 */
export function stopDomTranslation(): void {
  observer?.disconnect();
  observer = null;
  getDict = null;
  lastTemplateDict = null;
  templateRules = [];
  scheduled = false;
  pendingNodes = [];
}
