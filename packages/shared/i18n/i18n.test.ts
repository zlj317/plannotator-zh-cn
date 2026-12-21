import { describe, expect, test } from "bun:test";
import { resolveServerLocale, serverT, serverTLines, serverTTemplate, SERVER_TRANSLATIONS } from "./index";
import { serverZhCN } from "./zh-CN";

/**
 * 服务端 i18n 接缝（P3）。
 *
 * 这几条锁住的是**不会再变的行为**，不是文案本身：
 * - 英文（缺省语言）逐字节返回原文——CLI 与既有测试的断言、脚本里的字符串比较
 *   都靠它，一旦改动会让全部英文快照失效；
 * - 中文走词典，缺键或空译文回退英文；
 * - 插值只替换字典里给了的参数，句子结构（命令、路径、URL）原样保留。
 */
describe("server i18n", () => {
  test("English returns the text byte for byte, params or not", () => {
    expect(serverT("en", "Plannotator is up to date.")).toBe("Plannotator is up to date.");
    // 词典里有这条中文，但语言是 en：不得被翻。
    expect(serverT("en", "Plannotator is up to date.")).not.toBe(serverZhCN["Plannotator is up to date."]);
    expect(serverT("en", "Updated to {version}.", { version: "0.29.38" })).toBe("Updated to 0.29.38.");
  });

  test("a key the dictionary lacks stays English, in either language", () => {
    const unknown = "A sentence no dictionary has.";
    expect(serverT("en", unknown)).toBe(unknown);
    expect(serverT("zh-CN", unknown)).toBe(unknown);
  });

  test("zh-CN reads the dictionary and keeps commands, paths and URLs as they were", () => {
    expect(serverT("zh-CN", "Plannotator is up to date.")).toBe("Plannotator 已是最新版。");
    // 命令与路径在译文里仍是原文：键里没有占位符，译文也不得改写它们。
    expect(serverT("zh-CN", "Update: plannotator update")).toContain("plannotator update");
    expect(serverT("zh-CN", "Details: {log}", { log: "/home/ada/.plannotator/update.log" })).toBe(
      "详情：/home/ada/.plannotator/update.log",
    );
  });

  test("a param the caller omitted is left in place, never written as undefined", () => {
    expect(serverT("en", "Updated to {version}.")).toBe("Updated to {version}.");
    expect(serverT("zh-CN", "Updated to {version}.")).toBe("已更新到 {version}。");
    expect(serverT("en", "Updated to {version}.", { other: "x" })).toBe("Updated to {version}.");
  });

  test("one locale's dictionary leaves the other's text alone", () => {
    // 每一句英文原句在中文里都得换一种写法（不是同一串），否则就是漏翻。
    const same = Object.entries(SERVER_TRANSLATIONS["zh-CN"]).filter(([en, zh]) => en === zh);
    expect(same).toEqual([]);
    // 也不能有空译文冒充已翻：空串会让界面出现空白。
    const blank = Object.entries(SERVER_TRANSLATIONS["zh-CN"]).filter(([, zh]) => !zh.trim());
    expect(blank).toEqual([]);
  });

  test("an unknown locale falls back to English rather than throwing", () => {
    expect(resolveServerLocale("zh-CN")).toBe("zh-CN");
    expect(resolveServerLocale("en")).toBe("en");
    expect(resolveServerLocale(undefined)).toBe("en");
    expect(resolveServerLocale("zh-TW")).toBe("en");
    expect(resolveServerLocale(42)).toBe("en");
  });

  test("lines translate one by one, blank lines survive", () => {
    expect(serverTLines("en", ["Removed:", "", "Errors:"])).toBe("Removed:\n\nErrors:");
    expect(serverTLines("zh-CN", ["Removed:", "", "Errors:"])).toBe("已删除：\n\n错误：");
  });
  test("template keys match a sentence built at runtime, keeping its values", () => {
    const built = "Codex is not installed: `codex` is not on PATH. Install it with `npm i -g x`, then try again.";
    expect(serverTTemplate("zh-CN", built)).toBe("Codex 未安装：PATH 中没有 `codex`。请先运行 `npm i -g x` 安装，然后重试。");
    // 英文没有字典，模板不参与。
    expect(serverTTemplate("en", built)).toBeUndefined();
    // 未收录的句子不猜。
    expect(serverTTemplate("zh-CN", "Something nobody translated: 42")).toBeUndefined();
  });
});
