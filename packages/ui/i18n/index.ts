/**
 * @plannotator/ui 内置界面语言注册表。
 *
 * 只有 ui 自己的字典在这里聚合；editor / review-editor / inbox 的
 * 字典由各包的 i18n/zh-CN.ts 提供、由各应用入口合并（ui 不能反向
 * 依赖它们）。语言选择本身是设置 uiLocale（config/settings.ts），
 * 双写两处：cookie 供首帧渲染（入口在 configurePlannotatorUI 之前
 * 直接读它，所以切换后整页刷新即生效），config.json 供**没有 cookie
 * 的终端与服务器**（更新、卸载、引导）说同一种语言。
 */
import { storage } from '../utils/storage';
import { zhCN } from './zh-CN';

export { zhCN };

/** uiLocale 设置的合法取值：'en' 为英文缺省。 */
export const UI_LOCALES = ['en', 'zh-CN'] as const;
export type UiLocale = (typeof UI_LOCALES)[number];

/** uiLocale 的 cookie / storage 键（config/settings.ts 读写同一个键）。 */
export const UI_LOCALE_STORAGE_KEY = 'plannotator-locale';

/** 各语言对应的内置字典；'en' 无字典（t() 直接返回原文）。 */
export const UI_TRANSLATIONS: Record<Exclude<UiLocale, 'en'>, Record<string, string>> = {
  'zh-CN': zhCN,
};

/** 把任意存储值解析成合法 UiLocale（非法值回退英文）。 */
export function resolveUiLocale(raw: unknown): UiLocale {
  return raw === 'zh-CN' ? 'zh-CN' : 'en';
}

/** 读取当前浏览器选择的语言（不触发 configStore 的惰性初始化）。 */
export function currentUiLocale(): UiLocale {
  return resolveUiLocale(storage.getItem(UI_LOCALE_STORAGE_KEY));
}
