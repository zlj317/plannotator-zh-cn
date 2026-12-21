/**
 * Plannotator Data Directory
 *
 * Returns the base directory for all Plannotator data files.
 *
 * Priority:
 *   1.  PLANNOTATOR_DATA_DIR environment variable (with ~ expansion)
 *   2.  ~/.plannotator when it already exists (legacy default), unless it is
 *       a stray folder: it holds none of Plannotator's data while
 *       $XDG_DATA_HOME/plannotator does (see below)
 *   3.  $XDG_DATA_HOME/plannotator when XDG_DATA_HOME is a non-empty
 *       absolute path
 *   4.  Default: ~/.plannotator
 *
 * This mirrors PASTE_DATA_DIR for the paste service and allows users
 * to relocate all data (plans, history, drafts, config, hooks, sessions,
 * debug logs, IPC registry, etc.) via a single variable — useful for
 * XDG-style home directory cleanliness on Unix systems.
 *
 * The XDG fallback follows git's legacy-first pattern: an existing
 * ~/.plannotator wins, so current installs never move. Only when the legacy
 * directory is absent AND XDG_DATA_HOME is explicitly set does the XDG
 * location apply. Deliberately NOT implemented: the spec's implicit
 * ~/.local/share default (defaults stay unchanged when XDG_DATA_HOME is
 * unset) and any config/data/cache split — Plannotator uses one monolithic
 * directory.
 *
 * The stray-folder exception (#2305): skills and help text used to name
 * ~/.plannotator outright, so on an XDG install an agent could create
 * ~/.plannotator/hooks/compound/ or ~/.plannotator/config.json, and from then
 * on every Plannotator process silently switched to that near-empty folder,
 * leaving the person's plans and history unreachable. Plannotator itself
 * never creates the XDG folder while ~/.plannotator exists, so the two
 * coexist only when something else made one of them. When the XDG folder
 * holds Plannotator data (an entry of DATA_DIR_MARKERS) and ~/.plannotator
 * holds none, the XDG folder wins. In every other case (no XDG folder, or
 * ~/.plannotator holds data too) the result is the same as before.
 *
 * The same rule is mirrored, and must stay identical, in the Claude Code mod
 * (apps/hook/hooks/mod/launch.ts `dataDirOf`), the Amp plugin
 * (apps/amp-plugin/plannotator.ts) and the install scripts
 * (scripts/install.sh, install.ps1, install.cmd);
 * tests/data-dir-mirrors.test.ts runs each copy it can, and
 * scripts/check-data-dir-windows.ps1 runs the Windows ones on Windows.
 */

/**
 * 中文阅读提示：
 * 本文件只负责“数据目录在哪里”的解析，不创建目录，也不读写具体数据。
 * 优先级为 PLANNOTATOR_DATA_DIR（支持 ~）→ 非空且含有效数据的旧目录或
 * XDG 目录选择 → 默认 ~/.plannotator。旧目录已存在时通常继续沿用，避免
 * 升级后看不到历史；只有旧目录是误建空壳且 XDG 目录确有 Plannotator
 * 数据时才改选 XDG。DATA_DIR_MARKERS 是判断“是否真的用过”的依据。
 */

import { existsSync } from "fs";
import { homedir } from "os";
import { isAbsolute, join, resolve } from "path";

/**
 * Resolve the Plannotator data directory.
 *
 * If PLANNOTATOR_DATA_DIR is set and non-empty, the value is used
 * as the base directory. Leading ~ is expanded to the user's home
 * directory.
 *
 * Otherwise, ~/.plannotator is used when it exists (unless it is a stray
 * folder, see getDefaultPlannotatorDataDir); failing that,
 * $XDG_DATA_HOME/plannotator when XDG_DATA_HOME holds an absolute
 * path; failing that, ~/.plannotator.
 */
/** 解析当前进程的数据目录；显式环境变量优先，相对路径会转为绝对路径。 */
export function getPlannotatorDataDir(): string {
  const home = homedir();

  const envDir = process.env.PLANNOTATOR_DATA_DIR?.trim();
  if (envDir) {
    // Expand ~ to home directory
    if (envDir === "~") return home;
    if (envDir.startsWith("~/") || envDir.startsWith("~\\")) {
      return join(home, envDir.slice(2));
    }
    return resolve(envDir);
  }

  return getDefaultPlannotatorDataDir(home);
}

/**
 * Entries that only Plannotator itself writes into its data directory in
 * real use: plan history, the session registry (every server session),
 * annotation drafts, the Inbox, the Claude Code mod, and the installer's
 * flag record. A folder holding none of them has never been used by
 * Plannotator. Entries an agent was told to make (`hooks/`, `plans/`
 * reports, `config.json`) are deliberately absent. Mirrored in the mod, the
 * Amp plugin and the install scripts (see the header).
 */
export const DATA_DIR_MARKERS = [
  "history",
  "sessions",
  "drafts",
  "inbox",
  "claude-code-mod",
  "install-flags.json",
] as const;

/** Whether `dir` holds any of Plannotator's own data (DATA_DIR_MARKERS). */
/** 只要任一 DATA_DIR_MARKERS 存在，就认为该目录包含 Plannotator 自身数据。 */
export function holdsPlannotatorData(dir: string): boolean {
  return DATA_DIR_MARKERS.some((entry) => existsSync(join(dir, entry)));
}

/** `$XDG_DATA_HOME/plannotator` when XDG_DATA_HOME is a non-empty absolute path, else null. */
/** 仅当 XDG_DATA_HOME 是非空绝对路径时返回 $XDG_DATA_HOME/plannotator。 */
function xdgPlannotatorDataDir(): string | null {
  const xdgDataHome = process.env.XDG_DATA_HOME?.trim();
  return xdgDataHome && isAbsolute(xdgDataHome) ? join(xdgDataHome, "plannotator") : null;
}

/**
 * The data directory Plannotator uses when PLANNOTATOR_DATA_DIR is unset:
 * ~/.plannotator when it exists (unless it holds no Plannotator data while
 * $XDG_DATA_HOME/plannotator does), else $XDG_DATA_HOME/plannotator when
 * XDG_DATA_HOME holds an absolute path, else ~/.plannotator. `home` defaults
 * to `homedir()`. Tests and dev scripts compare against it to refuse the
 * person's real data directory (tests/helpers/real-data-dir.ts).
 */
/**
 * 未设置 PLANNOTATOR_DATA_DIR 时选择默认目录：优先沿用 ~/.plannotator，
 * 但若它不含任何有效数据、而 XDG 目录含有，则跳过这个误建空壳；旧目录不
 * 存在时采用合法的 XDG 路径，否则仍回退到 ~/.plannotator。
 */
export function getDefaultPlannotatorDataDir(home: string = homedir()): string {
  const legacyDir = join(home, ".plannotator");
  const xdgDir = xdgPlannotatorDataDir();

  if (existsSync(legacyDir)) {
    // A stray ~/.plannotator never hides an XDG folder that holds the data.
    // The XDG folder's own existence is checked first: one call, and the
    // markers are probed only on the rare machine where both folders exist.
    if (xdgDir && existsSync(xdgDir) && holdsPlannotatorData(xdgDir) && !holdsPlannotatorData(legacyDir)) {
      return xdgDir;
    }
    return legacyDir;
  }

  return xdgDir ?? legacyDir;
}

/**
 * When PLANNOTATOR_DATA_DIR is unset and both ~/.plannotator and
 * $XDG_DATA_HOME/plannotator exist: the one `getDefaultPlannotatorDataDir`
 * did not pick. Null otherwise. `plannotator data-dir` names it on stderr, so
 * a person whose files are split between the two can see why.
 */
/** 两个默认位置都存在时，返回本次未选中的目录；显式指定数据目录时不提示。 */
export function getUnusedPlannotatorDataDir(home: string = homedir()): string | null {
  if (process.env.PLANNOTATOR_DATA_DIR?.trim()) return null;
  const legacyDir = join(home, ".plannotator");
  const xdgDir = xdgPlannotatorDataDir();
  if (!xdgDir || !existsSync(legacyDir) || !existsSync(xdgDir)) return null;
  return getDefaultPlannotatorDataDir(home) === legacyDir ? xdgDir : legacyDir;
}
