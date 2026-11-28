# 反重力 (Antigravity 2.0) 外置中文汉化插件 / Antigravity 2.0 External Chinese Localization Plugin

<p align="center">
  <a href="https://github.com/MeliodasYa/antigravity-zh-cn/releases/latest">
    <img src="https://img.shields.io/github/v/release/MeliodasYa/antigravity-zh-cn?label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC&color=2563eb" alt="Latest Release" />
  </a>
  <a href="https://github.com/MeliodasYa/antigravity-zh-cn/releases">
    <img src="https://img.shields.io/github/downloads/MeliodasYa/antigravity-zh-cn/total?label=%E4%B8%8B%E8%BD%BD%E6%AC%A1%E6%95%B0&color=16a34a" alt="Downloads" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/github/license/MeliodasYa/antigravity-zh-cn?label=%E5%BC%80%E6%BA%90%E5%8D%8F%E8%AE%AE" alt="License" />
  </a>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-0078d4" alt="Windows" />
</p>

<p align="center">
  <a href="#简体中文">简体中文</a> · <a href="#english">English</a> · <a href="https://github.com/MeliodasYa/antigravity-zh-cn/releases/latest">📦 一键下载最新压缩包 (Download Latest ZIP)</a>
</p>

> 一款专为 **Google Antigravity 2.0** 桌面客户端设计的**外置、零侵入简体中文汉化插件**。一次安装、永久生效、随开随启、随关随退，电脑平时零后台占用。
>
> A **non-invasive external Simplified Chinese (zh-CN) localization plugin** for the **Google Antigravity 2.0** desktop app on Windows. Install once, persists across official updates, launches silently with Antigravity, and exits automatically when Antigravity closes — zero idle background usage.

---

## 简体中文

### ✨ 核心特性

- **一次安装，永久随行**：运行 `一键安装永久生效.bat` 接管桌面和开始菜单的 `Antigravity` 快捷方式（保留原图标与原名）。不修改 `Antigravity.exe` 或 `app.asar`，官方自动升级后**依然永久有效**。
- **仅在反重力打开时运行（随开随启、随关随退）**：不需要任何开机自启后台驻留进程。双击 `Antigravity` 时无黑框静默随行启动；**关闭反重力后汉化服务自动检测并立刻退出**，电脑后台零残留。
- **无损一键还原**：随时双击 `一键卸载还原.bat` 即可把所有快捷方式完整恢复为安装前状态。
- **防误翻隔离保护**：自动跳过代码块（`<pre>` / `<code>` / Monaco 编辑器 / 终端）、聊天正文与输入框内容，且仅作用于反重力自身 UI 窗口，不影响内置浏览器访问的外部网页。
- **右下角悬浮切换按钮**：界面右下角自带极简 `中 / EN` 悬浮胶囊（可拖动、点击实时无损切换中英文、右键临时隐藏）。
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
2. 编辑 `dict/zh-CN.json` 补充或优化词条（也可使用控制面板的「扫描未汉化词条」功能辅助提取）
3. 运行 `node test/test.mjs` 确保所有测试通过
4. 提交 Pull Request

### ⚠️ 免责声明

- 本项目为社区开源的外置汉化工具，与 Google / Antigravity 官方无任何关联。
- 插件通过 Chrome DevTools Protocol (CDP) 在运行时动态翻译界面文本，**不会修改、反编译或破坏 Antigravity 本体文件**，随时可一键无损还原。

### 📄 开源协议

本项目基于 [MIT License](LICENSE) 开源。

---

## English

### ✨ Key Features

- **Install Once, Survives App Updates**: Running `一键安装永久生效.bat` wraps your Desktop / Start Menu `Antigravity` shortcuts while preserving the original icon and name. Neither `Antigravity.exe` nor `app.asar` is ever modified, so localization keeps working seamlessly after official updates.
- **On-Demand Lifecycle (Zero Background Footprint)**: No startup services or always-on background daemons. Launching `Antigravity` silently starts the localization daemon without a console window; **as soon as Antigravity exits, the daemon shuts down automatically**.
- **Lossless One-Click Restore**: Run `一键卸载还原.bat` anytime to restore all shortcuts to their exact pre-installation state.
- **Smart Isolation Against Mis-Translation**: Automatically skips code blocks (`<pre>` / `<code>` / Monaco Editor / terminal), chat message content, and text inputs. Only attaches to Antigravity's own UI windows — external web pages in the built-in browser remain untouched.
- **Floating Toggle Pill**: A minimalist draggable `中 / EN` floating capsule in the bottom-right corner lets you toggle between Chinese and English losslessly in real time (right-click to temporarily hide).
- **Custom Dictionary Hot-Reload & Untranslated Scanner**: Changes to `dict/custom.json` apply immediately without restarting; the GUI control panel can scan and export untranslated UI strings from newer versions to `dict/untranslated.json`.

### 🚀 Quick Start

#### Option 1: Permanent Shortcut Mode (Recommended)

1. Download the latest `antigravity-zh-cn-v*.zip` from the [**Releases page**](https://github.com/MeliodasYa/antigravity-zh-cn/releases/latest) and extract it to a permanent folder.
2. Double-click **`一键安装永久生效.bat`** (or click **一键永久安装** in the GUI control panel).
3. Done! Launch **`Antigravity`** normally from your Desktop or Start Menu to enjoy the Simplified Chinese UI automatically.
   > If Antigravity is already open, close and relaunch it once to apply.
4. To revert completely, double-click **`一键卸载还原.bat`**.

#### Option 2: GUI Control Panel (Dictionary Editing / Scanning / Manual Control)

Double-click **`反重力汉化启动器.vbs`** to open the dark-themed control panel:
- One-click install / uninstall for permanent shortcut mode
- Live toggle between Simplified Chinese and English
- Edit and hot-reload `dict/custom.json`
- Scan current UI for untranslated phrases and export them to `dict/untranslated.json`

### 📂 Project Structure

```text
antigravity-zh-cn/
├── 一键安装永久生效.bat          # [Recommended] Install permanent shortcut wrapper
├── 一键卸载还原.bat              # Losslessly restore original Antigravity shortcuts
├── 反重力汉化启动器.vbs          # GUI control panel launcher (windowless)
├── 一键启动汉化(控制台版).bat    # Console-mode manual launcher
├── config.json                  # Port and runtime behavior configuration
├── dict/
│   ├── zh-CN.json               # Built-in Antigravity 2.0 zh-CN dictionary (1743 entries & 134 regex rules)
│   └── custom.json              # User custom dictionary (higher priority, hot-reloaded on save)
├── src/
│   ├── auto-launch.vbs          # Silent launcher with CLI argument passthrough
│   ├── install-shortcuts.ps1    # Shortcut backup, patching, and lossless restore script
│   ├── daemon.mjs               # Zero-dependency Node.js CDP localization daemon (--exit-with-app)
│   ├── injector.js              # Non-invasive DOM translation engine + floating toggle pill
│   └── gui.pyw                  # Windows GUI control panel (built-in Python Tkinter)
└── test/
    └── test.mjs                 # Automated test suite
```

### 📋 Requirements

- **OS**: Windows 10 / Windows 11
- **Node.js**: v18+ (zero external npm dependencies; uses standard Node.js built-ins only)
- **Python 3** *(optional)*: Only needed if you use the Tkinter GUI control panel (`反重力汉化启动器.vbs`)

### 🧪 Running Tests

```bash
node test/test.mjs
```

### 🤝 Contributing

Issues and Pull Requests are welcome for new version strings, improved translations, or script enhancements!

1. **Fork** this repository
2. Update `dict/zh-CN.json` (you can use the GUI's untranslated string scanner to help find new phrases)
3. Run `node test/test.mjs` and ensure all tests pass
4. Open a **Pull Request**

### ⚠️ Disclaimer

- This is an unofficial, community-maintained open-source localization tool and is not affiliated with Google or Antigravity.
- It translates UI text dynamically at runtime via Chrome DevTools Protocol (CDP) without modifying, decompiling, or altering any Antigravity binary or package files.

### 📄 License

Released under the [MIT License](LICENSE).
