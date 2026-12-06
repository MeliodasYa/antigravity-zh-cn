# 反重力 (Google Antigravity 2.0) 外置中文汉化插件 / Antigravity 2.0 External Chinese Localization Plugin

<p align="center">
  <a href="https://github.com/MeliodasYa/antigravity-zh-cn/releases/latest">
    <img src="https://img.shields.io/github/v/release/MeliodasYa/antigravity-zh-cn?label=Release&color=2563eb" alt="Latest Release" />
  </a>
  <a href="https://github.com/MeliodasYa/antigravity-zh-cn/releases">
    <img src="https://img.shields.io/github/downloads/MeliodasYa/antigravity-zh-cn/total?label=Downloads&color=16a34a" alt="Downloads" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/github/license/MeliodasYa/antigravity-zh-cn?label=License" alt="License" />
  </a>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-0078d4" alt="Windows" />
</p>

<p align="center">
  <a href="#简体中文">🇨🇳 简体中文</a> · <a href="#english">🇺🇸 English</a> · <a href="https://github.com/MeliodasYa/antigravity-zh-cn/releases/latest">📦 Download Latest ZIP / 下载最新压缩包</a>
</p>

> 一款专为 **Google Antigravity 2.0** 桌面客户端设计的**外置、零侵入简体中文汉化插件**。一次安装、永久生效、随开随启、随关随退，电脑平时零后台占用。
>
> A **non-invasive external Simplified Chinese (zh-CN) localization plugin** for the **Google Antigravity 2.0** desktop app on Windows. Install once, persists across official updates, launches silently with Antigravity, and exits automatically when Antigravity closes — zero idle background usage.

---

## 简体中文

<p align="center">
  <a href="https://github.com/MeliodasYa/antigravity-zh-cn/releases/latest">📦 一键下载最新压缩包</a> · <a href="#-使用方法">🚀 快速安装</a> · <a href="#-参与贡献">🤝 参与贡献</a>
</p>

### ✨ 核心特性

- **一次安装，永久随行**：运行 `一键安装永久生效.bat` 接管桌面和开始菜单的 `Antigravity` 快捷方式（保留原图标与原名）。不修改 `Antigravity.exe` 或 `app.asar`，官方自动升级后**依然永久有效**。
- **仅在反重力打开时运行（随开随启、随关随退）**：不需要任何开机自启后台驻留进程。双击 `Antigravity` 时无黑框静默随行启动；**关闭反重力后汉化服务自动检测并立刻退出**，电脑后台零残留。
- **无损一键还原**：随时双击 `一键卸载还原.bat` 即可把所有快捷方式完整恢复为安装前状态。
- **防误翻隔离保护**：自动跳过代码块（`<pre>` / `<code>` / Monaco 编辑器 / 终端）、聊天正文与输入框内容，且仅作用于反重力自身 UI 窗口，不影响内置浏览器访问的外部网页；同时保留英文模型名称、推理档位后缀（如 `Medium` / `High` / `Low`）、模型菜单状态徽章（如 `New` / `Beta` / `Preview`）以及 `Hooks`、`Token`、`Shell`、`MCP`、`Worktrees` 等常见开发术语，避免生硬直译。
- **右下角悬浮切换按钮**：界面右下角自带极简 `中 / EN` 悬浮胶囊（可拖动、点击实时无损切换中英文、右键临时隐藏）。
- **左上角刷新 / 重启胶囊（窗口控制区右侧）**：窗口左上角自带 Apple 风格毛玻璃微工具条，支持一键硬刷新当前窗口（重载界面与插件 MCP App 面板），以及二次确认一键重启 Antigravity（支持按住拖动微调位置、右键恢复默认位置；本地控制 API 同时暴露 `POST /api/reload-window` 与 `POST /api/restart-app`）。
- **自定义词典热重载 + 未汉化词条扫描**：修改 `dict/custom.json` 保存即实时生效，无需重启；在控制面板可一键扫描并导出未汉化的新版本词条。

### 🚀 使用方法

#### 方式一：永久随行安装（最推荐，一劳永逸）

1. 前往 [**Releases 页面**](https://github.com/MeliodasYa/antigravity-zh-cn/releases/latest) 下载最新的 `antigravity-zh-cn-v*.zip` 并解压到任意固定目录（请勿删除该目录）。
2. 双击运行 **`一键安装永久生效.bat`**（或在控制面板点击「一键永久安装」）。
3. 完成！以后像平时一样**直接双击桌面或开始菜单中的 `Antigravity` 图标**即可自动汉化。
   > 若当前反重力已开着，请关闭后重新打开一次即可看到中文界面。
4. 如需还原，双击 **`一键卸载还原.bat`** 即可无损恢复原状。

#### 方式二：打开控制面板（编辑词典 / 扫描新词条 / 手动管理）

双击 **`反重力汉化启动器.vbs`** 可打开暗色图形控制面板，支持：
- 一键安装 / 卸载永久随行模式
- 实时切换 简体中文 / English
- 编辑自定义词典并一键热重载
- 一键扫描当前界面未汉化的短语并导出到 `dict/untranslated.json`

### 📂 目录结构

```text
antigravity-zh-cn/
├── 一键安装永久生效.bat          # 【推荐】一次安装，接管 Antigravity 快捷方式（随开随退）
├── 一键卸载还原.bat              # 无损恢复原有 Antigravity 快捷方式
├── 反重力汉化启动器.vbs          # 图形控制面板（管理词典/导出未汉化词条/手动开关）
├── 一键启动汉化(控制台版).bat    # 控制台版手动启动器
├── config.json                  # 端口与行为配置
├── dict/
│   ├── zh-CN.json               # 内置 Antigravity 2.0 简体中文词典（1743 条词条 & 134 条规则）
│   └── custom.json              # 用户自定义词典（高优先级，保存即热重载）
├── src/
│   ├── auto-launch.vbs          # 静默随行引导器（无黑框，带参数透传）
│   ├── install-shortcuts.ps1    # 快捷方式备份、接管与无损还原脚本
│   ├── daemon.mjs               # 外置 CDP 汉化守护进程（纯 Node.js 零依赖，支持 --exit-with-app）
│   ├── injector.js              # 页面内非侵入式 DOM 翻译引擎 + 悬浮切换按钮
│   └── gui.pyw                  # Windows 图形控制面板（纯 Python Tkinter）
└── test/
    └── test.mjs                 # 自动化测试套件
```

### 📋 环境要求

- **操作系统**：Windows 10 / Windows 11
- **Node.js**：v18 及以上（核心汉化守护进程零外部依赖，仅需标准 Node.js 运行环境）
- **Python 3**（可选）：仅在使用图形控制面板（`反重力汉化启动器.vbs`）时需要（使用内置 Tkinter，无需安装第三方包）

### 🧪 运行测试

```bash
node test/test.mjs
```

### 🤝 参与贡献

欢迎提交 Issue 或 Pull Request 来补充新版本词条、优化翻译质量或改进脚本！

1. 点击页面右上角 **Fork** 本仓库
2. 编辑 `dict/zh-CN.json` 补充或优化词条（也可使用控制面板的「导出未汉化词条」功能辅助提取）
3. 运行 `node test/test.mjs` 确保所有测试通过
4. 提交 Pull Request

### ⚠️ 免责声明

- 本项目为社区开源的外置汉化工具，与 Google / Antigravity 官方无任何关联。
- 插件通过 Chrome DevTools Protocol (CDP) 在运行时动态翻译界面文本，**不会修改、反编译或破坏 Antigravity 本体文件**，随时可一键无损还原。

### 📄 开源协议

本项目基于 [MIT License](LICENSE) 开源。

---

## English

<p align="center">
  <a href="https://github.com/MeliodasYa/antigravity-zh-cn/releases/latest">📦 Download Latest ZIP</a> · <a href="#-getting-started">🚀 Quick Install</a> · <a href="#-contributing">🤝 Contributing</a>
</p>

### ✨ Key Features

- **Install Once, Persists Forever**: Run `一键安装永久生效.bat` to wrap your Desktop and Start Menu `Antigravity` shortcuts (preserving the original icon and name). Zero modification to `Antigravity.exe` or `app.asar` — **survives official auto-updates automatically**.
- **On-Demand Lifecycle (Zero Idle Overhead)**: No startup service or background daemon when Antigravity is closed. Double-clicking `Antigravity` launches the localization helper silently with no console window; **as soon as you close Antigravity, the helper exits automatically**.
- **One-Click Lossless Uninstall**: Run `一键卸载还原.bat` anytime to restore every shortcut to its exact original state.
- **Smart Isolation & Protection**: Automatically skips code blocks (`<pre>` / `<code>` / Monaco editor / terminal), chat messages, and text inputs, and only targets Antigravity's own UI windows (external websites opened in the built-in browser are untouched). Preserves English model names, effort suffixes (`Medium` / `High` / `Low`), model menu status badges (`New` / `Beta` / `Preview`), and common developer terms (`Hooks`, `Token`, `Shell`, `MCP`, `Worktrees`).
- **Floating Toggle Pill**: A minimalist draggable `中 / EN` pill at the bottom-right corner lets you switch between Simplified Chinese and English losslessly in real time (right-click to hide temporarily).
- **Top-Left Window Refresh & Restart Toolbar**: An Apple-style frosted-glass capsule mounted to the right of the top-left window controls provides one-click hard reload (reloads the UI and MCP App panels) and two-step confirmed Antigravity restart (draggable, right-click to reset position; also exposed via `POST /api/reload-window` and `POST /api/restart-app`).
- **Custom Dictionary Hot-Reload & Untranslated Scanner**: Edit `dict/custom.json` and save for instant live updates without restarting; use the GUI control panel to scan and export newly added untranslated UI strings.

### 🚀 Getting Started

#### Option 1: Permanent Auto-Attach Install (Recommended)

1. Go to the [**Releases page**](https://github.com/MeliodasYa/antigravity-zh-cn/releases/latest), download the latest `antigravity-zh-cn-v*.zip`, and extract it to a permanent folder (do not delete this folder).
2. Double-click **`一键安装永久生效.bat`** (or click "一键永久安装" in the GUI control panel).
3. Done! Launch **`Antigravity`** from your Desktop or Start Menu as usual and the Chinese UI will load automatically.
   > If Antigravity is already open, close and reopen it once for localization to take effect.
4. To revert at any time, double-click **`一键卸载还原.bat`**.

#### Option 2: GUI Control Panel (Custom Dictionary / Scan Strings / Manual Control)

Double-click **`反重力汉化启动器.vbs`** to open the dark-themed GUI control panel, where you can:
- Install / uninstall permanent auto-attach mode with one click
- Toggle Simplified Chinese / English live
- Edit your custom dictionary and hot-reload immediately
- Scan untranslated strings in the active UI and export them to `dict/untranslated.json`

### 📂 Directory Structure

```text
antigravity-zh-cn/
├── 一键安装永久生效.bat          # [Recommended] Install once to wrap Antigravity shortcuts
├── 一键卸载还原.bat              # Losslessly restore original Antigravity shortcuts
├── 反重力汉化启动器.vbs          # GUI Control Panel (dictionary editor / scanner / toggle)
├── 一键启动汉化(控制台版).bat    # Console launcher for manual/debug runs
├── config.json                  # Debug port and behavior settings
├── dict/
│   ├── zh-CN.json               # Built-in Antigravity 2.0 zh-CN dictionary (1,743 exact entries & 134 regex rules)
│   └── custom.json              # User custom overrides (highest priority, auto hot-reload on save)
├── src/
│   ├── auto-launch.vbs          # Silent windowless bootstrapper with argument passthrough
│   ├── install-shortcuts.ps1    # Shortcut backup, wrapping, and lossless restore script
│   ├── daemon.mjs               # External CDP localization daemon (zero-dependency Node.js, supports --exit-with-app)
│   ├── injector.js              # Non-invasive in-page DOM translation runtime + floating toggle pill
│   └── gui.pyw                  # Windows GUI control panel (built-in Python Tkinter)
└── test/
    └── test.mjs                 # Automated test suite
```

### 📋 Requirements

- **OS**: Windows 10 / Windows 11
- **Node.js**: v18 or higher (core localization daemon has zero external npm dependencies)
- **Python 3** (Optional): Only required for the GUI control panel (`反重力汉化启动器.vbs`), using built-in Tkinter with no third-party packages

### 🧪 Running Tests

```bash
node test/test.mjs
```

### 🤝 Contributing

Issues and Pull Requests are welcome to add new version strings, improve translations, or enhance the tooling!

1. **Fork** this repository
2. Edit `dict/zh-CN.json` to add or refine entries (you can use the "Export Untranslated" feature in the control panel to collect new strings)
3. Run `node test/test.mjs` and verify all tests pass
4. Open a Pull Request

### ⚠️ Disclaimer

- This is an independent open-source community localization tool and is not affiliated with Google or the official Antigravity team.
- Localization is applied dynamically at runtime via Chrome DevTools Protocol (CDP). **No Antigravity binaries or files are ever modified, decompiled, or patched**, and everything can be reverted cleanly with one click.

### 📄 License

Released under the [MIT License](LICENSE).
