import { afterEach, describe, expect, test } from "bun:test";
import * as vscode from "vscode";
import { serverTTemplate } from "@plannotator/shared/i18n";
import { et, extensionLocale, htmlLang } from "./i18n";

/**
 * 扩展宿主侧的中文接缝（P4）。
 *
 * 锁住的行为：
 * - 语言只看 VS Code 自己的 `env.language`：非中文（含缺省/其它语言）逐字节英文；
 * - 中文时精确键查词典并填 `{name}` 占位符；
 * - 共享包拼出的整句（带运行期值）走模板键，值原样保留；
 * - 未收录的句子原样返回，不抛错、不产生 undefined。
 */
const env = (vscode as { env: { language?: string } }).env;

describe("extension i18n", () => {
  afterEach(() => {
    delete env.language;
  });

  test("no language, or a language other than Chinese, stays English", () => {
    expect(extensionLocale()).toBe("en");
    expect(htmlLang()).toBe("en");
    expect(et("Plannotator panel opened")).toBe("Plannotator panel opened");
    env.language = "fr";
    expect(extensionLocale()).toBe("en");
    expect(et("Plannotator panel opened")).toBe("Plannotator panel opened");
  });

  test("zh-CN reads the dictionary and fills params", () => {
    env.language = "zh-cn";
    expect(extensionLocale()).toBe("zh-CN");
    expect(htmlLang()).toBe("zh-CN");
    expect(et("Plannotator panel opened")).toBe("已打开 Plannotator 面板");
    expect(et("Could not read {agent}'s models: {error}", { agent: "Codex", error: "boom" })).toBe(
      "无法读取 Codex 的模型列表：boom",
    );
    // 参数里带路径或命令时，原值照抄，不翻译。
    expect(et("Saved {file}. It opens in any browser.", { file: "/tmp/guide.html" })).toBe(
      "已保存 /tmp/guide.html。任何浏览器都能打开。",
    );
  });

  test("a sentence built at runtime matches its template key", () => {
    env.language = "zh-cn";
    // packages/acp-client 的整句：智能体名与命令都是运行期值。
    const built = "Codex is not installed: `codex` is not on PATH. Install it with `npm i -g @openai/codex`, then try again.";
    expect(et(built)).toBe("Codex 未安装：PATH 中没有 `codex`。请先运行 `npm i -g @openai/codex` 安装，然后重试。");
    // 英文下模板不参与，原文返回。
    delete env.language;
    expect(et(built)).toBe(built);
    expect(serverTTemplate("en", built)).toBeUndefined();
  });

  test("a sentence no dictionary has stays as it was", () => {
    env.language = "zh-cn";
    const unknown = "Something nobody wrote a translation for: 42";
    expect(et(unknown)).toBe(unknown);
    expect(serverTTemplate("zh-CN", unknown)).toBeUndefined();
  });
});
