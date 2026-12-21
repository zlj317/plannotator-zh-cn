import React from 'react';
import ReactDOM from 'react-dom/client';
import { IN_DESKTOP, InboxApp, readSettingsAtLoad } from '@plannotator/inbox';
import { configurePlannotatorUI } from '@plannotator/ui/configure';
import { currentUiLocale, UI_TRANSLATIONS } from '@plannotator/ui/i18n';
import { zhCN as inboxZhCN } from '@plannotator/inbox/i18n/zh-CN';
import { inboxRowsExtraZhCN } from '@plannotator/inbox/i18n/zh-CN-rows-extra';
import { onCaughtRenderError, RegionBoundary } from '@plannotator/ui/components/RegionBoundary';
import './index.css';

// 按语言设置（Settings → General 的 uiLocale，存在 cookie 里）合并注入 zh-CN
// 界面字典：'en' 不注入，保持英文缺省；切换语言经 Settings 整页刷新生效。
// 这里必须在 configurePlannotatorUI 之前直接读存储——字典是注入的，早于任何
// React 渲染。（同一设置也会写进 config.json，供终端与服务器用。）
const uiLocale = currentUiLocale();
configurePlannotatorUI({
  languageSetting: true,
  ...(uiLocale === 'zh-CN'
    ? { translations: { ...UI_TRANSLATIONS['zh-CN'], ...inboxZhCN, ...inboxRowsExtraZhCN } }
    : {}),
});

readSettingsAtLoad();
// Plannotator Desktop's window: its top strip and heading (inbox.css "Desktop"); "mac": the traffic lights over the page.
if (IN_DESKTOP) document.documentElement.setAttribute('data-desktop', /Mac/.test(navigator.platform) ? 'mac' : '');

// The service worker that shows notices on a phone and opens a tapped notice's thread (packages/server/inbox-service-worker.ts).
// The browser allows one only over HTTPS or on this computer.
// Reading `navigator.serviceWorker` throws where storage is blocked (Firefox): the Inbox runs without the worker there.
try {
  if (window.isSecureContext && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {});
  }
} catch {
  // No worker: notices are the page's own.
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Could not find root element to mount to');

ReactDOM.createRoot(rootElement, { onCaughtError: onCaughtRenderError }).render(
  <React.StrictMode>
    {/* The last resort: a draw that throws past every region's own boundary never leaves the page blank. */}
    <RegionBoundary name="Inbox" page>
      <InboxApp />
    </RegionBoundary>
  </React.StrictMode>,
);
