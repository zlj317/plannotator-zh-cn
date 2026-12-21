/**
 * 服务端 / CLI 面向人的中文文案（P3）。
 *
 * 只收录**由服务器或 CLI 直接打印给人看**的句子：安装、更新、卸载的提示与
 * 结果，以及交互式无参调用时的引导。不收录：
 *   - `--help` / 用法文本（CLI 契约，也是智能体读取的说明，保持英文）；
 *   - hook JSON、tool 描述、反馈导出（agent-facing，见 AGENTS.md）；
 *   - 日志行（`[plannotator] Warning: ...`，排障时按原文搜索）；
 *   - 命令名、路径、URL、退出码。
 *
 * 键是英文原文，与 `packages/ui/utils/i18n.ts` 同一套 `{name}` 插值约定，方便
 * 在两处之间搬句子时不必改写法。
 */
import { vscodeZhCN } from './zh-CN-vscode';

export const serverZhCN: Record<string, string> = {
  // ---------- update（apps/hook/server/update-command.ts） ----------
  'Unknown option: {arg}': '未知选项：{arg}',
  'This is a development build of Plannotator (no release version), so there is nothing to update.':
    '这是 Plannotator 的开发构建（没有发布版本号），没有可更新的内容。',
  'To install a release: {command}': '要安装正式版本，请运行：{command}',
  'Update checks are off ({source}). Checking because you asked.': '已关闭更新检查（{source}）。因为你主动要求，本次仍然检查。',
  'Could not ask GitHub for the latest release: {error}': '无法向 GitHub 查询最新版本：{error}',
  'To install the newest release anyway, run:': '仍然要安装最新版本，请运行：',
  'Plannotator {current} is installed. Up to date (checked just now).': '已安装 Plannotator {current}，就是最新版（刚刚检查过）。',
  'Plannotator {latest} is available (you have {current}).': '有新版本 Plannotator {latest}（你当前是 {current}）。',
  'Update: plannotator update': '更新：plannotator update',
  "What's new: {url}": '更新内容：{url}',
  "This copy of Plannotator was not installed by the install script, so it can't update itself":
    '这份 Plannotator 不是用安装脚本装的，因此无法自行更新',
  'Run:': '请运行：',
  'Another update is already running. Its output is in {log}': '已有另一个更新在运行，它的输出在 {log} 里。',
  'Plannotator {current} is installed. Up to date.': '已安装 Plannotator {current}，就是最新版。',
  "Installing v{version} with your last install's choices: {flags}": '正在安装 v{version}，沿用上次安装的选项：{flags}',
  'Installing v{version}.': '正在安装 v{version}。',
  'The update was interrupted. Plannotator is still {current}; the lock is released, so run plannotator update again when you like.':
    '更新被中断。Plannotator 仍是 {current}；锁已释放，你可以随时再次运行 plannotator update。',
  "The update to {latest} stopped: the download didn't match the checksum Plannotator fetched for it.":
    '更新到 {latest} 已中止：下载内容的校验和与 Plannotator 取得的不一致。',
  '{current} is still installed and works. Try again later, or on another network: plannotator update':
    '{current} 仍然安装着且可以正常使用。请稍后再试，或换个网络运行：plannotator update',
  'Details: {log}': '详情：{log}',
  "Couldn't prepare the update: {staging}. {current} is still installed and works.":
    '无法准备更新：{staging}。{current} 仍然安装着且可以正常使用。',
  'Or use another temp folder:': '或者换一个临时目录：',
  "Couldn't download the update: the connection presented a revoked certificate. {current} is still installed and works.":
    '无法下载更新：连接出示的证书已被吊销。{current} 仍然安装着且可以正常使用。',
  "Don't install Plannotator over this network. Try again on another network: plannotator update":
    '不要在这个网络环境下安装 Plannotator。换个网络再试：plannotator update',
  "Couldn't download the update. {current} is still installed and works. Try again later: plannotator update":
    '无法下载更新。{current} 仍然安装着且可以正常使用。请稍后再试：plannotator update',
  'If this keeps happening, download it from {url}': '如果一直如此，请从这里下载：{url}',
  'or install it yourself:': '或者自行安装：',
  'If this keeps happening, install it yourself:': '如果一直如此，请自行安装：',
  'or download it from {url}': '或从这里下载：{url}',
  'This copy of Plannotator was not installed by the install script, so it can\'t update itself (the install script manages {path}). Run:':
    '这份 Plannotator 不是用安装脚本装的，因此无法自行更新（安装脚本管理的是 {path}）。请运行：',
  "Updated to {version}.": '已更新到 {version}。',
  'Open reviews keep running on {current}. The Inbox shows Update to restart onto {latest}.':
    '已打开的审阅仍在 {current} 上运行。收件箱里会显示“更新”，点击后可重启到 {latest}。',
  'Open reviews keep running on {current}; new ones start on {latest}.':
    '已打开的审阅仍在 {current} 上运行；新开的会用 {latest}。',
  'The Claude Code plugin updates separately: {commands}': 'Claude Code 插件另行更新：{commands}',
  'If your network inspects HTTPS with its own certificate, point NODE_EXTRA_CA_CERTS at that certificate:':
    '如果你的网络用自有证书检查 HTTPS，请把 NODE_EXTRA_CA_CERTS 指向那张证书：',
  '{advice}, then: plannotator update': '{advice}，然后运行：plannotator update',
  'then: plannotator update': '然后运行：plannotator update',
  // update.ts 的 updateStagingAdvice 三种出路（packages/core/update-exit-codes.ts）。
  'Free some space there': '请先腾出空间',
  'Make it writable': '请把它设为可写',
  'Create it': '请先创建它',
  'Check that folder': '请检查该目录',

  // ---------- uninstall（packages/server/uninstall.ts、apps/hook/server/index.ts） ----------
  'Purge will permanently delete Plannotator data in {dataDir}.':
    '彻底清除会永久删除 {dataDir} 里的 Plannotator 数据。',  'This data is local-only. It is not stored on a Plannotator server and cannot be recovered after purge.':
    '这些数据只在本机。它不存在于任何 Plannotator 服务器上，清除后无法恢复。',
  'Removed:': '已删除：',
  'Would remove:': '将删除：',
  'Preserved:': '已保留：',
  'Warnings:': '警告：',
  'Errors:': '错误：',
  'Uninstall cancelled.': '已取消卸载。',
  'Dry run complete; no changes were made.': '试运行结束，没有做任何改动。',
  'Uninstall requires confirmation. Re-run with --yes in a non-interactive shell.':
    '卸载需要确认。请在非交互式 shell 里加上 --yes 重新运行。',
  'Local Plannotator data in {dataDir} will be preserved.': '{dataDir} 里的本地 Plannotator 数据会被保留。',
  "Type 'purge' to permanently uninstall and delete local data: ":
    '输入 purge 以彻底卸载并删除本地数据：',
  'Remove Plannotator-installed components? [y/N] ': '要移除 Plannotator 安装的组件吗？[y/N] ',
  'Known local Plannotator data was purged from {dataDir}.':
    '已从 {dataDir} 彻底清除已知的本地 Plannotator 数据。',
  'Local Plannotator data was preserved in {dataDir}.': '本地 Plannotator 数据已保留在 {dataDir}。',

  // ---------- 界面里的更新回执（packages/server/inbox.ts、auto-update.ts、inbox-machines.ts） ----------
  // 这些是服务器回给页面的 `error` 字段，客户端直接当消息体显示。`code` 与
  // `outcome` 是程序契约，不翻译。机器名是用户起的，走占位符原样插入。
  'An update is already running.': '已有另一个更新在运行。',
  "This copy of Plannotator was not installed by the install script, so it can't update itself.":
    '这份 Plannotator 不是用安装脚本装的，因此无法自行更新。',
  'This is a development build; there is nothing to update.': '这是开发构建，没有可更新的内容。',
  'No newer release is known yet.': '目前还没有发现更新的版本。',
  'Plannotator is up to date.': 'Plannotator 已是最新版。',
  'The install script could not be started; see update.log.': '无法启动安装脚本，请查看 update.log。',
  'The update could not start.': '更新没能启动。',
  "{name}'s copy of Plannotator was not installed by the install script, so it can't update itself.":
    '{name} 上的这份 Plannotator 不是用安装脚本装的，因此无法自行更新。',
  '{name} is up to date.': '{name} 已是最新版。',
  '{name} could not reach GitHub to find the newest release.': '{name} 连不上 GitHub，无法查找最新版本。',
  'The install script could not be started on {name}.': '无法在 {name} 上启动安装脚本。',
  '{name} runs a development build.': '{name} 跑的是开发构建。',
  'The update could not start on {name}.': '无法在 {name} 上启动更新。',

  // ---------- 交互式无参调用（apps/hook/server/cli.ts） ----------
  'plannotator (without arguments) is usually launched automatically by Claude Code hooks.':
    'plannotator（不带参数）通常由 Claude Code 的钩子自动启动。',
  'It expects hook JSON on stdin.': '它期望从标准输入读到钩子的 JSON。',
  'For interactive use, try:': '要在终端里手动使用，可以试试：',
  "Run 'plannotator --help' for top-level usage.": "运行 'plannotator --help' 查看顶层用法。",

  // ---------- VS Code 扩展（apps/vscode-extension，见 zh-CN-vscode.ts） ----------
  ...vscodeZhCN,
};
