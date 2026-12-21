/**
 * i18n 接缝测试（utils/i18n）：英文键字典的注入、回退与插值。
 * 守护的行为：不注入字典时 t() 原样返回英文（缺省行为不变）；
 * 缺键 / 空白译文回退英文；{name} 占位符插值。
 */
import { describe, expect, it, afterEach } from 'bun:test';
import { t, setTranslations, resetTranslations, setLocaleSwitchOffered, getLocaleSwitchOffered } from './i18n';

afterEach(() => {
  resetTranslations();
  setLocaleSwitchOffered(false);
});

describe('t()', () => {
  it('未注入字典时原样返回英文', () => {
    expect(t('Approve')).toBe('Approve');
  });

  it('注入字典后返回译文', () => {
    setTranslations({ 'Approve': '批准' });
    expect(t('Approve')).toBe('批准');
  });

  it('缺键回退英文', () => {
    setTranslations({ 'Approve': '批准' });
    expect(t('Request changes')).toBe('Request changes');
  });

  it('空白译文回退英文', () => {
    setTranslations({ 'Approve': '   ' });
    expect(t('Approve')).toBe('Approve');
  });

  it('整体替换字典（重复调用不合并旧键）', () => {
    setTranslations({ 'Approve': '批准' });
    setTranslations({ 'Cancel': '取消' });
    expect(t('Approve')).toBe('Approve');
    expect(t('Cancel')).toBe('取消');
  });

  it('{name} 占位符替换为参数', () => {
    setTranslations({ '{n} files selected': '已选中 {n} 个文件' });
    expect(t('{n} files selected', { n: 3 })).toBe('已选中 3 个文件');
  });

  it('英文原文里的占位符在无字典时也插值', () => {
    expect(t('{n} files selected', { n: 7 })).toBe('7 files selected');
  });
});

describe('语言选择项开关', () => {
  it('默认关闭，打开后可见', () => {
    expect(getLocaleSwitchOffered()).toBe(false);
    setLocaleSwitchOffered(true);
    expect(getLocaleSwitchOffered()).toBe(true);
  });
});
