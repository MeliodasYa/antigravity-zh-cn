#!/usr/bin/env node
/**
 * Antigravity 2.0 External Chinese Localization Daemon (Zero Dependencies)
 * Connects to Antigravity via Chrome DevTools Protocol (CDP) and injects
 * the non-invasive DOM localization engine without modifying any app files.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');

const CONFIG_PATH = path.join(ROOT_DIR, 'config.json');
const BASE_DICT_PATH = path.join(ROOT_DIR, 'dict', 'zh-CN.json');
const CUSTOM_DICT_PATH = path.join(ROOT_DIR, 'dict', 'custom.json');
const UNTRANSLATED_PATH = path.join(ROOT_DIR, 'dict', 'untranslated.json');
const INJECTOR_PATH = path.join(ROOT_DIR, 'src', 'injector.js');
const CLOSE_TO_TRAY_SRC = path.join(ROOT_DIR, 'src', 'close-to-tray.cs');
const CLOSE_TO_TRAY_EXE = path.join(ROOT_DIR, 'src', 'close-to-tray.exe');

const DEFAULT_CONFIG = {
  debugPort: 19222,
  controlPort: 19223,
  antigravityPath: '',
  enabledByDefault: true,
  showFloatingButton: true,
  showWindowToolbar: true,
  autoLaunchAntigravity: true,
  closeToTray: true,
  extraArgs: [],
};

function saveConfigPatch(patch) {
  try {
    let current = {};
    if (fs.existsSync(CONFIG_PATH)) {
      current = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    }
    const merged = { ...current, ...patch };
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(merged, null, 2) + '\n', 'utf8');
  } catch {
    // Ignore config write errors
  }
}

export function ensureCloseToTrayExe() {
  if (process.platform !== 'win32') return Promise.resolve(null);
  if (!fs.existsSync(CLOSE_TO_TRAY_SRC)) return Promise.resolve(null);

  try {
    if (fs.existsSync(CLOSE_TO_TRAY_EXE)) {
      const srcMtime = fs.statSync(CLOSE_TO_TRAY_SRC).mtimeMs;
      const exeMtime = fs.statSync(CLOSE_TO_TRAY_EXE).mtimeMs;
      if (exeMtime >= srcMtime) {
        return Promise.resolve(CLOSE_TO_TRAY_EXE);
      }
    }
  } catch {
    // Recompile below
  }

  const cscCandidates = [
    path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
    path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
  ];
  const cscExe = cscCandidates.find((p) => fs.existsSync(p));
  if (!cscExe) return Promise.resolve(null);

  return new Promise((resolve) => {
    execFile(
      cscExe,
      [
        '/nologo',
        '/target:winexe',
        '/optimize+',
        `/out:${CLOSE_TO_TRAY_EXE}`,
        '/reference:System.dll',
        '/reference:System.Windows.Forms.dll',
        CLOSE_TO_TRAY_SRC,
      ],
      { windowsHide: true, timeout: 15000 },
      (err) => {
        if (err || !fs.existsSync(CLOSE_TO_TRAY_EXE)) {
          resolve(null);
        } else {
          resolve(CLOSE_TO_TRAY_EXE);
        }
      }
    );
  });
}

export function loadConfig() {
  try {
    const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function loadMergedDictionary() {
  let base = { exact: {}, patterns: [] };
  let custom = { exact: {}, patterns: [] };

  try {
    base = JSON.parse(fs.readFileSync(BASE_DICT_PATH, 'utf8'));
  } catch (err) {
    console.error('[词典] 读取内置词典失败:', err.message);
  }

  try {
    if (fs.existsSync(CUSTOM_DICT_PATH)) {
      custom = JSON.parse(fs.readFileSync(CUSTOM_DICT_PATH, 'utf8'));
    }
  } catch (err) {
    console.error('[词典] 读取自定义词典失败 (请检查 JSON 格式):', err.message);
  }

  return {
    exact: {
      ...(base.exact || {}),
      ...(custom.exact || {}),
    },
    patterns: [
      ...(Array.isArray(custom.patterns) ? custom.patterns : []),
      ...(Array.isArray(base.patterns) ? base.patterns : []),
    ],
  };
}

export function findAntigravityExe(configuredPath = '') {
  const candidates = [
    configuredPath,
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'antigravity', 'Antigravity.exe'),
    path.join(process.env.ProgramFiles || '', 'Antigravity', 'Antigravity.exe'),
    path.join(process.env['ProgramFiles(x86)'] || '', 'Antigravity', 'Antigravity.exe'),
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // Ignore
    }
  }
  return null;
}

/**
 * Determine whether a CDP target URL belongs to Antigravity's own Hub UI
 * (strictly skips external web pages loaded inside Antigravity's browser preview,
 * DevTools windows, and blank pages).
 */
export function isAntigravityUiTarget(target) {
  if (!target || !target.webSocketDebuggerUrl) return false;
  if (target.type !== 'page' && target.type !== 'webview' && target.type !== 'iframe') return false;

  const url = String(target.url || '');
  if (!url) return false;
  if (
    url.startsWith('devtools://') ||
    url.startsWith('chrome://') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('about:') ||
    url.startsWith('data:')
  ) {
    return false;
  }

  // Antigravity 2.0 Hub window loads from https://127.0.0.1:<port>/ (or localhost)
  return /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(url);
}

function buildInjectionScript(dict, options) {
  const injectorSource = fs.readFileSync(INJECTOR_PATH, 'utf8');
  const bootstrap = JSON.stringify({
    dict,
    enabled: options.enabled,
    showFloatingButton: options.showFloatingButton,
    showWindowToolbar: options.showWindowToolbar !== false,
  });
  return `window.__AGY_ZH_BOOTSTRAP__ = ${bootstrap};\n${injectorSource}`;
}

class CdpClient {
  constructor(wsUrl, onClose, onEvent) {
    this.wsUrl = wsUrl;
    this.onClose = onClose;
    this.onEvent = onEvent || null;
    this.nextId = 1;
    this.pending = new Map();
    this.ws = null;
    this.scriptId = null;
    this.connected = false;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;

      const timer = setTimeout(() => {
        reject(new Error('CDP WebSocket 连接超时'));
        try { ws.close(); } catch {}
      }, 6000);

      ws.addEventListener('open', () => {
        clearTimeout(timer);
        this.connected = true;
        resolve();
      });

      ws.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.id && this.pending.has(msg.id)) {
            const { resolve: res, reject: rej } = this.pending.get(msg.id);
            this.pending.delete(msg.id);
            if (msg.error) {
              rej(new Error(msg.error.message || 'CDP Error'));
            } else {
              res(msg.result);
            }
          } else if (!msg.id && msg.method && this.onEvent) {
            this.onEvent(msg.method, msg.params || {});
          }
        } catch {
          // Ignore malformed message
        }
      });

      ws.addEventListener('close', () => {
        clearTimeout(timer);
        this.connected = false;
        for (const { reject: rej } of this.pending.values()) {
          rej(new Error('CDP 连接已关闭'));
        }
        this.pending.clear();
        if (this.onClose) this.onClose();
      });

      ws.addEventListener('error', (err) => {
        clearTimeout(timer);
        if (!this.connected) {
          reject(err instanceof Error ? err : new Error('CDP WebSocket 错误'));
        }
      });
    });
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      if (!this.ws || !this.connected) {
        return reject(new Error('CDP 未连接'));
      }
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: false,
    });
    if (res && res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || '页面执行脚本异常');
    }
    return res && res.result ? res.result.value : undefined;
  }

  close() {
    try {
      if (this.ws) this.ws.close();
    } catch {
      // Ignore
    }
  }
}

function isAntigravityProcessRunning() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve(false);
    execFile(
      'tasklist',
      ['/FI', 'IMAGENAME eq Antigravity.exe', '/NH'],
      { windowsHide: true },
      (err, stdout) => {
        if (err) return resolve(false);
        resolve(String(stdout || '').toLowerCase().includes('antigravity.exe'));
      }
    );
  });
}

function stopAntigravityProcess() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve(false);
    execFile(
      'taskkill',
      ['/IM', 'Antigravity.exe', '/F'],
      { windowsHide: true },
      () => resolve(true)
    );
  });
}

export class LocalizationDaemon {
  constructor(config, options = {}) {
    this.config = config;
    this.exitWithApp = Boolean(options.exitWithApp);
    this.passthroughArgs = Array.isArray(options.passthroughArgs) ? options.passthroughArgs : [];
    this.enabled = Boolean(config.enabledByDefault);
    this.closeToTrayEnabled = config.closeToTray !== false;
    this.closeToTrayProc = null;
    this.dict = loadMergedDictionary();
    this.sessions = new Map(); // targetId -> { target, client }
    this.logs = [];
    this.pollTimer = null;
    this.watchTimers = new Map();
    this.watchers = [];
    this.httpServer = null;
    this.debugPortReachable = false;
    this.sawAppRunning = false;
    this.appGoneStreak = 0;
    this.restartingApp = false;
    this.startedAt = Date.now();
  }

  log(msg) {
    const ts = new Date().toLocaleTimeString('zh-CN', { hour12: false });
    const line = `[${ts}] ${msg}`;
    this.logs.push(line);
    if (this.logs.length > 200) this.logs.shift();
    console.log(line);
  }

  async fetchTargets() {
    const url = `http://127.0.0.1:${this.config.debugPort}/json/list`;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1500);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async attachTarget(target) {
    if (this.sessions.has(target.id)) return;

    const client = new CdpClient(
      target.webSocketDebuggerUrl,
      () => {
        if (this.sessions.has(target.id)) {
          this.sessions.delete(target.id);
          this.log(`窗口已断开: ${target.title || target.url}`);
        }
      },
      (method, params) => {
        if (method === 'Runtime.bindingCalled' && params?.name === '__agyZhBridge') {
          try {
            const payload = JSON.parse(String(params.payload || '{}'));
            if (payload.action === 'reload') {
              void this.reloadWindows(target.id);
            } else if (payload.action === 'restart') {
              void this.restartAntigravity();
            }
          } catch {
            // Ignore malformed bridge payload
          }
        }
      }
    );

    // Reserve slot to prevent duplicate concurrent attaches
    this.sessions.set(target.id, { target, client });

    try {
      await client.connect();
      await client.send('Page.enable');
      await client.send('Runtime.enable');
      try {
        await client.send('Runtime.addBinding', { name: '__agyZhBridge' });
      } catch {
        // Ignore if binding already registered
      }

      const script = buildInjectionScript(this.dict, {
        enabled: this.enabled,
        showFloatingButton: this.config.showFloatingButton,
        showWindowToolbar: this.config.showWindowToolbar !== false,
      });

      const addRes = await client.send('Page.addScriptToEvaluateOnNewDocument', {
        source: script,
      });
      client.scriptId = addRes && addRes.identifier ? addRes.identifier : null;

      await client.evaluate(script);
      this.log(`已注入汉化引擎 -> ${target.title || 'Antigravity 主窗口'} (${target.url})`);
    } catch (err) {
      this.sessions.delete(target.id);
      client.close();
      this.log(`连接窗口失败 (${target.url}): ${err.message}`);
    }
  }

  async pollOnce() {
    const targets = await this.fetchTargets();
    if (!Array.isArray(targets)) {
      if (this.debugPortReachable) {
        this.debugPortReachable = false;
        this.log(`调试端口 ${this.config.debugPort} 已断开，等待反重力状态确认...`);
      }

      if (this.exitWithApp && !this.restartingApp) {
        const running = await isAntigravityProcessRunning();
        if (running) {
          this.sawAppRunning = true;
          this.appGoneStreak = 0;
        } else {
          const gracePassed = Date.now() - this.startedAt > 20000;
          if (this.sawAppRunning || gracePassed) {
            this.appGoneStreak++;
            if (this.appGoneStreak >= 2) {
              this.log('检测到反重力已关闭，外置汉化服务自动退出。');
              this.stop();
              return;
            }
          }
        }
      }
      return;
    }

    this.sawAppRunning = true;
    this.appGoneStreak = 0;

    if (!this.debugPortReachable) {
      this.debugPortReachable = true;
      this.log(`已检测到反重力调试端口 127.0.0.1:${this.config.debugPort}`);
    }

    const activeIds = new Set();
    for (const target of targets) {
      if (isAntigravityUiTarget(target)) {
        activeIds.add(target.id);
        if (!this.sessions.has(target.id)) {
          await this.attachTarget(target);
        }
      }
    }

    // Clean up gone targets
    for (const [id, session] of this.sessions.entries()) {
      if (!activeIds.has(id)) {
        session.client.close();
        this.sessions.delete(id);
      }
    }
  }

  async broadcastDictUpdate() {
    this.dict = loadMergedDictionary();
    const dictJson = JSON.stringify(this.dict);
    const fullScript = buildInjectionScript(this.dict, {
      enabled: this.enabled,
      showFloatingButton: this.config.showFloatingButton,
      showWindowToolbar: this.config.showWindowToolbar !== false,
    });

    let updated = 0;
    for (const { client } of this.sessions.values()) {
      try {
        if (client.scriptId) {
          try {
            await client.send('Page.removeScriptToEvaluateOnNewDocument', {
              identifier: client.scriptId,
            });
          } catch {
            // Ignore stale scriptId after navigation/reload
          }
          client.scriptId = null;
        }
        const addRes = await client.send('Page.addScriptToEvaluateOnNewDocument', {
          source: fullScript,
        });
        client.scriptId = addRes && addRes.identifier ? addRes.identifier : null;

        await client.evaluate(fullScript);
        updated++;
      } catch (err) {
        this.log(`热重载词典失败: ${err.message}`);
      }
    }

    this.log(
      `词典已热重载（精准词条 ${Object.keys(this.dict.exact).length} 条，规则 ${this.dict.patterns.length} 条，已同步 ${updated} 个窗口）`
    );
    return {
      exactCount: Object.keys(this.dict.exact).length,
      patternCount: this.dict.patterns.length,
      updatedWindows: updated,
    };
  }

  async setEnabledAll(nextState) {
    this.enabled = typeof nextState === 'boolean' ? nextState : !this.enabled;
    for (const { client } of this.sessions.values()) {
      try {
        await client.evaluate(
          `window.__AGY_ZH__ && window.__AGY_ZH__.setEnabled(${this.enabled})`
        );
      } catch {
        // Ignore
      }
    }
    this.log(`汉化状态已切换为: ${this.enabled ? '简体中文 (已开启)' : 'English (已暂停)'}`);
    return this.enabled;
  }

  async collectUntranslatedAll() {
    const merged = new Set();
    for (const { client } of this.sessions.values()) {
      try {
        const list = await client.evaluate(
          `window.__AGY_ZH__ ? window.__AGY_ZH__.collectUntranslated() : []`
        );
        if (Array.isArray(list)) {
          for (const item of list) merged.add(item);
        }
      } catch (err) {
        this.log(`扫描未汉化词条出错: ${err.message}`);
      }
    }

    const sorted = Array.from(merged).sort();
    const template = {};
    for (const key of sorted) {
      template[key] = '';
    }
    fs.writeFileSync(
      UNTRANSLATED_PATH,
      JSON.stringify(
        {
          _hint: '以下为当前反重力界面中扫描到的未翻译英文短文本，填写中文后复制到 dict/custom.json 的 exact 中即可实时生效！',
          count: sorted.length,
          exact: template,
        },
        null,
        2
      ),
      'utf8'
    );
    this.log(`已扫描并导出 ${sorted.length} 条未汉化候选词条 -> dict/untranslated.json`);
    return { count: sorted.length, file: UNTRANSLATED_PATH, items: sorted };
  }

  async launchAntigravity({ restart = false } = {}) {
    const exePath = findAntigravityExe(this.config.antigravityPath);
    if (!exePath) {
      return {
        ok: false,
        error: '未找到 Antigravity.exe，请在 config.json 中手动配置 antigravityPath',
      };
    }

    const targets = await this.fetchTargets();
    if (Array.isArray(targets)) {
      return { ok: true, status: 'already_debug_ready', message: '反重力已在汉化调试模式运行' };
    }

    const running = await isAntigravityProcessRunning();
    if (running && !restart) {
      return {
        ok: false,
        status: 'running_without_debug',
        message: '检测到反重力正在普通模式下运行（未开启调试端口），需要重启反重力以启用外置汉化。',
      };
    }

    if (running && restart) {
      this.log('正在关闭普通模式下的反重力进程...');
      await stopAntigravityProcess();
      await new Promise((r) => setTimeout(r, 1500));
    }

    const args = [
      `--remote-debugging-port=${this.config.debugPort}`,
      ...(Array.isArray(this.config.extraArgs) ? this.config.extraArgs : []),
      ...this.passthroughArgs,
    ];

    this.log(`正在启动反重力: "${exePath}" ${args.join(' ')}`);
    const child = spawn(exePath, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.unref();

    return { ok: true, status: 'launched', message: '已启动汉化版反重力，正在等待窗口就绪...' };
  }

  async reloadWindows(targetId = null) {
    let reloaded = 0;
    const entries = targetId && this.sessions.has(targetId)
      ? [[targetId, this.sessions.get(targetId)]]
      : Array.from(this.sessions.entries());

    for (const [, session] of entries) {
      if (!session?.client) continue;
      try {
        await session.client.send('Page.reload', { ignoreCache: true });
        reloaded++;
      } catch (err) {
        this.log(`刷新窗口失败: ${err.message}`);
      }
    }

    this.log(`已硬刷新 ${reloaded} 个 Antigravity 窗口`);
    return { ok: true, reloadedWindows: reloaded };
  }

  async restartAntigravity() {
    if (this.restartingApp) {
      return { ok: false, status: 'restarting', message: '正在重启 Antigravity，请稍候...' };
    }
    const exePath = findAntigravityExe(this.config.antigravityPath);
    if (!exePath) {
      return {
        ok: false,
        error: '未找到 Antigravity.exe，请在 config.json 中手动配置 antigravityPath',
      };
    }

    this.restartingApp = true;
    this.log('收到重启指令，正在重启 Antigravity...');
    try {
      for (const s of this.sessions.values()) {
        s.client.close();
      }
      this.sessions.clear();
      this.debugPortReachable = false;

      await stopAntigravityProcess();
      const deadline = Date.now() + 5000;
      await new Promise((r) => setTimeout(r, 800));
      while (Date.now() < deadline) {
        const stillRunning = await isAntigravityProcessRunning();
        if (!stillRunning) break;
        await new Promise((r) => setTimeout(r, 300));
      }

      const args = [
        `--remote-debugging-port=${this.config.debugPort}`,
        ...(Array.isArray(this.config.extraArgs) ? this.config.extraArgs : []),
        ...this.passthroughArgs,
      ];

      this.log(`正在重新启动反重力: "${exePath}" ${args.join(' ')}`);
      const child = spawn(exePath, args, {
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      child.unref();

      this.sawAppRunning = false;
      this.appGoneStreak = 0;
      this.startedAt = Date.now();
      return { ok: true, status: 'restarted', message: '已重启 Antigravity，正在重新附着窗口...' };
    } finally {
      this.restartingApp = false;
    }
  }

  watchDictionaries() {
    for (const filePath of [BASE_DICT_PATH, CUSTOM_DICT_PATH, INJECTOR_PATH]) {
      if (!fs.existsSync(filePath)) continue;
      try {
        const watcher = fs.watch(filePath, () => {
          clearTimeout(this.watchTimers.get(filePath));
          this.watchTimers.set(
            filePath,
            setTimeout(() => {
              this.broadcastDictUpdate();
            }, 300)
          );
        });
        this.watchers.push(watcher);
      } catch {
        // Ignore watch errors
      }
    }
  }

  async startCloseToTrayHelper() {
    if (!this.closeToTrayEnabled || process.platform !== 'win32') return false;
    if (this.closeToTrayProc && !this.closeToTrayProc.killed) return true;

    const exePath = await ensureCloseToTrayExe();
    if (!exePath) {
      this.log('未启用关闭最小化到托盘（缺少 close-to-tray.exe 或系统编译器）');
      return false;
    }

    try {
      const child = spawn(exePath, ['--parent-pid', String(process.pid)], {
        detached: false,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.on('exit', () => {
        if (this.closeToTrayProc === child) {
          this.closeToTrayProc = null;
        }
      });
      this.closeToTrayProc = child;
      this.log('已启用「关闭窗口最小化到后台」(仅保留反重力本体托盘图标，Win+Shift+A 可随时呼出)');
      return true;
    } catch (err) {
      this.log(`启动关闭最小化助手失败: ${err.message}`);
      return false;
    }
  }

  stopCloseToTrayHelper() {
    if (!this.closeToTrayProc) return;
    const proc = this.closeToTrayProc;
    this.closeToTrayProc = null;
    try {
      if (!proc.killed) proc.kill();
    } catch {
      // Ignore
    }
  }

  async setCloseToTray(nextState) {
    const enabled = typeof nextState === 'boolean' ? nextState : !this.closeToTrayEnabled;
    this.closeToTrayEnabled = enabled;
    this.config.closeToTray = enabled;
    saveConfigPatch({ closeToTray: enabled });

    if (enabled) {
      await this.startCloseToTrayHelper();
    } else {
      this.stopCloseToTrayHelper();
      this.log('已关闭「关闭窗口最小化到后台」功能');
    }
    return this.closeToTrayEnabled;
  }

  async getStatus() {
    const running = await isAntigravityProcessRunning();
    return {
      ok: true,
      enabled: this.enabled,
      closeToTray: this.closeToTrayEnabled,
      closeToTrayRunning: Boolean(this.closeToTrayProc && !this.closeToTrayProc.killed),
      debugPort: this.config.debugPort,
      controlPort: this.config.controlPort,
      debugPortReachable: this.debugPortReachable,
      antigravityRunning: running,
      antigravityPath: findAntigravityExe(this.config.antigravityPath),
      attachedCount: this.sessions.size,
      attachedWindows: Array.from(this.sessions.values()).map((s) => ({
        title: s.target.title || 'Antigravity',
        url: s.target.url,
      })),
      dictStats: {
        exactCount: Object.keys(this.dict.exact).length,
        patternCount: this.dict.patterns.length,
      },
      logs: this.logs.slice(-40),
    };
  }

  startControlServer() {
    return new Promise((resolve, reject) => {
      const readBody = (req) =>
        new Promise((res) => {
          let buf = '';
          req.on('data', (chunk) => (buf += chunk));
          req.on('end', () => {
            try {
              res(buf ? JSON.parse(buf) : {});
            } catch {
              res({});
            }
          });
        });

      const server = http.createServer(async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        try {
          const url = new URL(req.url || '/', `http://127.0.0.1:${this.config.controlPort}`);

          if (req.method === 'GET' && url.pathname === '/api/status') {
            res.end(JSON.stringify(await this.getStatus()));
            return;
          }

          if (req.method === 'POST' && url.pathname === '/api/toggle') {
            const body = await readBody(req);
            const state = await this.setEnabledAll(body.enabled);
            res.end(JSON.stringify({ ok: true, enabled: state }));
            return;
          }

          if (req.method === 'POST' && url.pathname === '/api/close-to-tray') {
            const body = await readBody(req);
            const state = await this.setCloseToTray(body.enabled);
            res.end(JSON.stringify({ ok: true, closeToTray: state }));
            return;
          }

          if (req.method === 'POST' && url.pathname === '/api/reload-dict') {
            const stats = await this.broadcastDictUpdate();
            res.end(JSON.stringify({ ok: true, ...stats }));
            return;
          }

          if (req.method === 'POST' && url.pathname === '/api/collect') {
            const result = await this.collectUntranslatedAll();
            res.end(JSON.stringify({ ok: true, ...result }));
            return;
          }

          if (req.method === 'POST' && url.pathname === '/api/launch') {
            const body = await readBody(req);
            const result = await this.launchAntigravity({ restart: Boolean(body.restart) });
            res.end(JSON.stringify(result));
            return;
          }

          if (req.method === 'POST' && url.pathname === '/api/reload-window') {
            const result = await this.reloadWindows();
            res.end(JSON.stringify(result));
            return;
          }

          if (req.method === 'POST' && url.pathname === '/api/restart-app') {
            res.end(JSON.stringify({ ok: true, status: 'restarting', message: '正在重启 Antigravity...' }));
            setTimeout(() => {
              void this.restartAntigravity();
            }, 80);
            return;
          }

          if (req.method === 'POST' && url.pathname === '/api/shutdown') {
            res.end(JSON.stringify({ ok: true }));
            setTimeout(() => this.stop(), 100);
            return;
          }

          res.statusCode = 404;
          res.end(JSON.stringify({ ok: false, error: 'Not Found' }));
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });

      server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
          this.log(`控制端口 ${this.config.controlPort} 已被占用，可能已有汉化守护进程在运行。`);
          resolve(false);
        } else {
          reject(err);
        }
      });

      server.listen(this.config.controlPort, '127.0.0.1', () => {
        this.httpServer = server;
        this.log(`外置汉化服务已就绪 (控制端口 127.0.0.1:${this.config.controlPort})`);
        resolve(true);
      });
    });
  }

  async start({ launch = false, restart = false } = {}) {
    const started = await this.startControlServer();
    if (!started) {
      // Another localization daemon is already active: if --launch was requested,
      // forward launch/focus args directly to Antigravity.exe and exit cleanly.
      if (launch) {
        const exePath = findAntigravityExe(this.config.antigravityPath);
        if (exePath) {
          const child = spawn(exePath, this.passthroughArgs, {
            detached: true,
            stdio: 'ignore',
            windowsHide: false,
          });
          child.unref();
        }
      }
      return false;
    }

    this.watchDictionaries();
    if (this.closeToTrayEnabled) {
      await this.startCloseToTrayHelper();
    }
    this.log(
      `已加载词典：精准词条 ${Object.keys(this.dict.exact).length} 条，动态规则 ${this.dict.patterns.length} 条${this.exitWithApp ? '（随反重力关闭自动退出模式）' : ''}`
    );

    if (launch) {
      const res = await this.launchAntigravity({ restart });
      if (res.message) this.log(res.message);
      if (res.error) this.log(`错误: ${res.error}`);
      if (this.exitWithApp && res.status === 'running_without_debug') {
        // Focus existing Antigravity window and exit so no idle daemon lingers
        const exePath = findAntigravityExe(this.config.antigravityPath);
        if (exePath) {
          const child = spawn(exePath, this.passthroughArgs, {
            detached: true,
            stdio: 'ignore',
            windowsHide: false,
          });
          child.unref();
        }
        this.stop();
        return false;
      }
    }

    await this.pollOnce();
    this.pollTimer = setInterval(() => {
      this.pollOnce();
    }, 1500);
    return true;
  }

  stop(exitProcess = true) {
    this.log('正在停止反重力外置汉化服务...');
    this.stopCloseToTrayHelper();
    if (this.pollTimer) clearInterval(this.pollTimer);
    for (const w of this.watchers) {
      try { w.close(); } catch {}
    }
    for (const s of this.sessions.values()) {
      s.client.close();
    }
    this.sessions.clear();
    if (this.httpServer) {
      try { this.httpServer.close(); } catch {}
    }
    if (exitProcess) {
      process.exit(0);
    }
  }
}

// CLI Entrypoint
const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  const rawArgs = process.argv.slice(2);
  const sepIdx = rawArgs.indexOf('--');
  const args = sepIdx === -1 ? rawArgs : rawArgs.slice(0, sepIdx);
  const passthroughArgs = sepIdx === -1 ? [] : rawArgs.slice(sepIdx + 1);
  const config = loadConfig();

  const portIdx = args.indexOf('--port');
  if (portIdx !== -1 && args[portIdx + 1]) {
    config.debugPort = Number(args[portIdx + 1]) || config.debugPort;
  }

  const launch = args.includes('--launch') || (!args.includes('--no-launch') && config.autoLaunchAntigravity);
  const restart = args.includes('--restart');
  const exitWithApp = args.includes('--exit-with-app');

  const daemon = new LocalizationDaemon(config, { exitWithApp, passthroughArgs });
  process.on('SIGINT', () => daemon.stop());
  process.on('SIGTERM', () => daemon.stop());

  daemon.start({ launch, restart });
}
