import React from 'react';
import ReactDOM from 'react-dom/client';
import App from '@plannotator/review-editor';
import { ReviewWorkerPoolProvider } from '@plannotator/review-editor/worker-pool';
import { onCaughtRenderError, RegionBoundary } from '@plannotator/ui/components/RegionBoundary';
import { configurePlannotatorUI } from '@plannotator/ui/configure';
import { currentUiLocale, UI_TRANSLATIONS } from '@plannotator/ui/i18n';
import { zhCN as reviewZhCN } from '@plannotator/review-editor/i18n/zh-CN';

// The page the code review server serves (Bun and Pi): it has /api/usage-count,
// so the toolbar's anonymous usage counts go there. The Inbox, which shows
// reviews with the same parts, leaves this off.
// 按语言设置（Settings → General 的 uiLocale，存在 cookie 里）合并注入 zh-CN
// 界面字典：'en' 不注入，保持英文缺省；切换语言经 Settings 整页刷新生效。
// 这里必须在 configurePlannotatorUI 之前直接读存储——字典是注入的，早于任何
// React 渲染。（同一设置也会写进 config.json，供终端与服务器用。）
const uiLocale = currentUiLocale();
configurePlannotatorUI({
  usageCount: true,
  languageSetting: true,
  ...(uiLocale === 'zh-CN'
    ? { translations: { ...UI_TRANSLATIONS['zh-CN'], ...reviewZhCN } }
    : {}),
});
import '@plannotator/review-editor/styles';
import '@plannotator/review-editor/tree-styles';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement, { onCaughtError: onCaughtRenderError });
root.render(
  <React.StrictMode>
    {/* Worker-pool syntax highlighting — tokenization off the main thread
        (diffshub parity). Pierre's CodeView/FileDiff pick the pool up from
        context automatically. */}
    <ReviewWorkerPoolProvider>
      {/* The last resort: a draw that throws past every region's own boundary never leaves the page blank. */}
      <RegionBoundary name="Code review" page>
        <App />
      </RegionBoundary>
    </ReviewWorkerPoolProvider>
  </React.StrictMode>
);
