/**
 * `plannotator update [--check]`: install the newest stable release now.
 *
 * It runs the same thing as background auto-update and the Inbox's Update
 * now: the install script for the pinned tag with the remembered install
 * flags, under update.lock, logging to update.log and recording
 * update-result.json (packages/server/auto-update.ts). Here it runs in the
 * foreground so the person sees the installer's output as it happens.
 *
 * Asking GitHub is an explicit action, so it happens even when automatic
 * update checks are off (PLANNOTATOR_UPDATE_CHECK=0); it says so.
 *
 * Exit codes: 0 up to date, updated, or `--check`; 1 the update could not run
 * or failed (including a download that did not match its checksum, or one
 * that could not be downloaded: the old binary is kept either way); 2 usage.
 */

import { homedir } from "node:os";
import { configUiLocale, loadConfig, parseUpdateCheckEnv, resolveUpdateCheck } from "@plannotator/shared/config";
import { serverT, type ServerLocale } from "@plannotator/shared/i18n";
import { getPlannotatorDataDir } from "@plannotator/shared/data-dir";
import { readInboxRegistry } from "@plannotator/shared/inbox/registry";
import {
  CLAUDE_PLUGIN_UPDATE_COMMANDS,
  installCommandFor,
  installerFlagArgs,
  isNewerStableVersion,
  parseStableVersion,
  knownLatestRelease,
  readInstallFlags,
  readUpdateState,
  releaseUrlFor,
  runReleaseCheck,
  type FetchReleaseResult,
} from "@plannotator/shared/update-check";
import {
  autoUpdatePaths,
  beginManualUpdate,
  isManagedBinary,
  managedBinaryPath,
  runInstallerForeground,
  UPDATE_CHECKSUM_MISMATCH,
  UPDATE_PREPARE_FAILED,
  type InstallerLaunch,
} from "@plannotator/server/auto-update";
import { stagingFailureIn, tlsFailureIn, withoutLogOnlyLines } from "@plannotator/server/update-log";
import { UPDATE_OTHER_TMPDIR_COMMAND, updateStagingAdvice } from "@plannotator/core/update-exit-codes";
import { UPDATE_COMMAND_USAGE } from "./cli";

export interface UpdateCommandDeps {
  currentVersion: string | undefined;
  dataDir?: string;
  execPath?: string;
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  now?: () => number;
  out?: (text: string) => void;
  err?: (text: string) => void;
  fetchReleasePage?: () => Promise<FetchReleaseResult>;
  fetchRelease?: () => Promise<FetchReleaseResult>;
  runInstaller?: (launch: InstallerLaunch, write: (chunk: string) => void) => Promise<number>;
}

function checksOffSource(env: NodeJS.ProcessEnv): string | null {
  const fromEnv = parseUpdateCheckEnv(env);
  if (fromEnv === false) return "PLANNOTATOR_UPDATE_CHECK=0";
  if (fromEnv === true) return null;
  return resolveUpdateCheck(loadConfig(), env) ? null : '{ "updateCheck": false } in config.json';
}

/**
 * 证书被拒（即使已经用上本机根证书）时的出路：让人把网络自己那张证书交给
 * Node。命令行长这样是 POSIX shell，Windows 上不显示（见调用点）。
 */
function extraCaAdvice(locale: ServerLocale): string {
  return (
    serverT(
      locale,
      'If your network inspects HTTPS with its own certificate, point NODE_EXTRA_CA_CERTS at that certificate:',
    ) +
    "\n" +
    "  NODE_EXTRA_CA_CERTS=/path/to/its-root.pem plannotator update\n"
  );
}

export async function runUpdateCommand(args: string[], deps: UpdateCommandDeps): Promise<number> {
  const out = deps.out ?? ((t: string) => process.stdout.write(t));
  const err = deps.err ?? ((t: string) => process.stderr.write(t));
  const env = deps.env ?? process.env;
  const platform = deps.platform ?? process.platform;
  const dataDir = deps.dataDir ?? getPlannotatorDataDir();
  const now = deps.now ?? Date.now;
  // 终端里的人看到的语言：与界面共用 config.json 的 uiLocale（终端没有 cookie）。
  // 句子里夹着命令、路径与 URL，一律原样插入，不翻译。
  const locale = configUiLocale();
  const say = (text: string, params?: Record<string, string | number>) => serverT(locale, text, params);

  let checkOnly = false;
  for (const arg of args) {
    if (arg === "--check") checkOnly = true;
    else {
      // 用法文本是 CLI 契约（智能体也读它），保持英文；只有“未知选项”那句翻译。
      err(`${say('Unknown option: {arg}', { arg })}\n\n${UPDATE_COMMAND_USAGE}\n`);
      return 2;
    }
  }

  const current = deps.currentVersion;
  const flags = readInstallFlags(dataDir).flags;
  const command = installCommandFor(platform, flags);
  if (!current || !parseStableVersion(current)) {
    err(
      say('This is a development build of Plannotator (no release version), so there is nothing to update.') +
        `\n${say('To install a release: {command}', { command })}\n`,
    );
    return 1;
  }

  const off = checksOffSource(env);
  if (off) err(`${say('Update checks are off ({source}). Checking because you asked.', { source: off })}\n`);

  const checked = await runReleaseCheck({
    dataDir,
    now,
    enabled: () => true,
    force: true,
    ...(deps.fetchReleasePage && { fetchReleasePage: deps.fetchReleasePage }),
    ...(deps.fetchRelease && { fetchRelease: deps.fetchRelease }),
  });
  if (checked.outcome === "failed") {
    // The install script finds the newest release on its own (the API, else
    // the release page), so it works when this check does not.
    err(
      `${say('Could not ask GitHub for the latest release: {error}', { error: checked.error })}\n` +
        `${say('To install the newest release anyway, run:')}\n  ${command}\n` +
        // Still refused with this computer's roots too (#2701): the same way out as a download's certificate error.
        // Its command line is POSIX shell, so not on Windows.
        (platform !== "win32" && /certificate/i.test(checked.error) ? extraCaAdvice(locale) : ""),
    );
    return 1;
  }
  const latest = knownLatestRelease(readUpdateState(dataDir))?.version ?? null;
  if (!latest || !isNewerStableVersion(latest, current)) {
    out(`${say('Plannotator {current} is installed. Up to date (checked just now).', { current })}\n`);
    return 0;
  }

  out(`${say('Plannotator {latest} is available (you have {current}).', { latest, current })}\n`);
  if (checkOnly) {
    out(`${say('Update: plannotator update')}\n${say("What's new: {url}", { url: releaseUrlFor(latest) })}\n`);
    return 0;
  }

  const execPath = deps.execPath ?? process.execPath;
  const home = env.HOME || homedir();
  const managed = isManagedBinary(execPath, platform, env, home);
  const begun = beginManualUpdate({
    currentVersion: current,
    dataDir,
    now,
    platform,
    isManaged: () => managed,
  });
  if (begun.outcome === "unmanaged") {
    err(
      say(
        "This copy of Plannotator was not installed by the install script, so it can't update itself (the install script manages {path}). Run:",
        { path: managedBinaryPath(platform, env, home) },
      ) + `\n  ${command}\n`,
    );
    return 1;
  }
  if (begun.outcome === "locked") {
    err(`${say('Another update is already running. Its output is in {log}', { log: autoUpdatePaths(dataDir).log })}\n`);
    return 1;
  }
  if (begun.outcome !== "ready") {
    out(`${say('Plannotator {current} is installed. Up to date.', { current })}\n`);
    return 0;
  }

  const shown = installerFlagArgs(begun.launch.flags, platform);
  out(
    shown.length > 0
      ? `${say("Installing v{version} with your last install's choices: {flags}", { version: latest, flags: shown.join(" ") })}\n`
      : `${say('Installing v{version}.', { version: latest })}\n`,
  );
  const run = deps.runInstaller ?? runInstallerForeground;
  let printed = "";
  const code = await run(begun.launch, (text) => {
    printed += text;
    // Notes meant for update.log only (the tee still writes them there).
    const shown = withoutLogOnlyLines(text);
    if (shown) out(shown);
  });
  if (code === 130) {
    err(
      `${say('The update was interrupted. Plannotator is still {current}; the lock is released, so run plannotator update again when you like.', { current })}\n`,
    );
    return 130;
  }
  // Safe updates: never the `curl | bash` line here. After a mismatch it
  // would send the person through the very connection that just failed.
  if (code === UPDATE_CHECKSUM_MISMATCH) {
    err(
      `${say("The update to {latest} stopped: the download didn't match the checksum Plannotator fetched for it.", { latest })}\n` +
        `${say('{current} is still installed and works. Try again later, or on another network: plannotator update', { current })}\n` +
        `${say('Details: {log}', { log: autoUpdatePaths(dataDir).log })}\n`,
    );
    return 1;
  }
  if (code === UPDATE_PREPARE_FAILED) {
    const staging = stagingFailureIn(printed);
    if (staging) {
      // Downloaded, but the temp folder could not hold it: not a network problem.
      err(
        `${say("Couldn't prepare the update: {staging}. {current} is still installed and works.", { staging, current })}\n` +
          `${say('{advice}, then: plannotator update', { advice: say(updateStagingAdvice(staging)) })}\n` +
          `${say('Or use another temp folder:')}\n  ${UPDATE_OTHER_TMPDIR_COMMAND}\n` +
          `${say('Details: {log}', { log: autoUpdatePaths(dataDir).log })}\n`,
      );
      return 1;
    }
    const tls = tlsFailureIn(printed);
    if (tls === "revoked") {
      // A blocked key: the network is the problem, and curl would trust it.
      err(
        `${say("Couldn't download the update: the connection presented a revoked certificate. {current} is still installed and works.", { current })}\n` +
          `${say("Don't install Plannotator over this network. Try again on another network: plannotator update")}\n` +
          `${say('Details: {log}', { log: autoUpdatePaths(dataDir).log })}\n`,
      );
      return 1;
    }
    // A failed download can be a lasting local condition (a proxy, a network
    // that inspects HTTPS), so the way out is always shown.
    const extraCa = extraCaAdvice(locale);
    if (tls === "untrusted" && platform === "darwin") {
      // macOS curl still trusts emSign G3: should a network that holds a
      // leaked key get "untrusted" instead of "revoked", the release page
      // (the browser's own trust) comes before the `curl | bash` line.
      err(
        `${say("Couldn't download the update. {current} is still installed and works. Try again later: plannotator update", { current })}\n` +
          extraCa +
          `${say('If this keeps happening, download it from {url}', { url: releaseUrlFor(latest) })}\n` +
          `${say('or install it yourself:')}\n  ${command}\n` +
          `${say('Details: {log}', { log: autoUpdatePaths(dataDir).log })}\n`,
      );
      return 1;
    }
    err(
      `${say("Couldn't download the update. {current} is still installed and works. Try again later: plannotator update", { current })}\n` +
        `${say('If this keeps happening, install it yourself:')}\n  ${command}\n` +
        `${say('or download it from {url}', { url: releaseUrlFor(latest) })}\n` +
        (tls === "untrusted" ? extraCa : "") +
        `${say('Details: {log}', { log: autoUpdatePaths(dataDir).log })}\n`,
    );
    return 1;
  }
  if (code !== 0) {
    err(
      `${say("The update didn't install: the install script exited with code {code}. Plannotator is still {current}.", { code, current })}\n` +
        `${say('The log says what went wrong: {log}', { log: autoUpdatePaths(dataDir).log })}\n` +
        `${say('Or run the install script yourself: {command}', { command })}\n`,
    );
    return 1;
  }
  out(`${say('Updated to {version}.', { version: latest })} ${say("What's new: {url}", { url: releaseUrlFor(latest) })}\n`);
  out(
    readInboxRegistry(dataDir)
      ? `${say('Open reviews keep running on {current}. The Inbox shows Update to restart onto {latest}.', { current, latest })}\n`
      : `${say('Open reviews keep running on {current}; new ones start on {latest}.', { current, latest })}\n`,
  );
  if (begun.launch.flags.includes("skip-claude-plugin")) {
    out(`${say('The Claude Code plugin updates separately: {commands}', { commands: CLAUDE_PLUGIN_UPDATE_COMMANDS.join(" && ") })}\n`);
  }
  return 0;
}
