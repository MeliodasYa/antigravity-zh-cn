import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import {
  ROOT_DIR,
  loadConfig,
  loadMergedDictionary,
  findAntigravityExe,
  isAntigravityUiTarget,
  LocalizationDaemon,
} from '../src/daemon.mjs';

const require = createRequire(import.meta.url);
const { compileDictionary, translateText, createEngine } = require('../src/injector.js');

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    console.error(`  [FAIL] ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// Minimal DOM mock for verifying tree-walk, code isolation, and lossless toggle
function makeMockDom() {
  class MockNode {
    constructor(nodeType) {
      this.nodeType = nodeType;
      this.parentElement = null;
      this.childNodes = [];
    }
  }
  class MockText extends MockNode {
    constructor(value) {
      super(3);
      this.nodeValue = value;
    }
  }
  class MockElement extends MockNode {
    constructor(tagName, attrs = {}) {
      super(1);
      this.tagName = tagName.toUpperCase();
      this.attrs = new Map(Object.entries(attrs));
      this.id = attrs.id || '';
      this.className = attrs.class || '';
    }
    append(...children) {
      for (const ch of children) {
        const node = typeof ch === 'string' ? new MockText(ch) : ch;
        node.parentElement = this;
        this.childNodes.push(node);
      }
      return this;
    }
    hasAttribute(k) { return this.attrs.has(k); }
    getAttribute(k) { return this.attrs.get(k) ?? null; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    get previousElementSibling() {
      if (!this.parentElement) return null;
      const siblings = this.parentElement.childNodes.filter((n) => n.nodeType === 1);
      const idx = siblings.indexOf(this);
      return idx > 0 ? siblings[idx - 1] : null;
    }
    matches(selector) {
      const parts = selector.split(',').map((s) => s.trim()).filter(Boolean);
      return parts.some((sel) => {
        if (sel.startsWith('.')) return this.className.split(/\s+/).includes(sel.slice(1));
        if (sel.startsWith('#')) return this.id === sel.slice(1);
        if (/^[a-z]+$/i.test(sel)) return this.tagName === sel.toUpperCase();
        if (sel.startsWith('[')) {
          const attrMatches = [...sel.matchAll(/\[([^\]=^$]+)(?:([=^$]=?)"([^"]*)")?\]/g)];
          if (!attrMatches.length) return false;
          return attrMatches.every(([, name, op, val]) => {
            if (!this.hasAttribute(name)) return false;
            const cur = this.getAttribute(name);
            if (!op) return true;
            if (op === '=') return cur === val;
            if (op === '^=') return cur.startsWith(val);
            if (op === '$=') return cur.endsWith(val);
            return false;
          });
        }
        return false;
      });
    }
    closest(selector) {
      let cur = this;
      while (cur) {
        if (cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
  }
  const body = new MockElement('body');
  return {
    MockElement,
    MockText,
    document: { body, readyState: 'complete', getElementById: () => null },
    window: { localStorage: null },
  };
}

console.log('Running Antigravity ZH-CN automated tests...\n');

await test('Dictionary JSON & regex patterns compile cleanly', () => {
  const dict = loadMergedDictionary();
  const exactCount = Object.keys(dict.exact).length;
  assert.ok(exactCount >= 250, `Expected >= 250 exact entries, got ${exactCount}`);
  assert.ok(dict.patterns.length >= 30, `Expected >= 30 patterns, got ${dict.patterns.length}`);

  for (const p of dict.patterns) {
    assert.doesNotThrow(() => new RegExp(p.regex, p.flags || ''), `Bad regex: ${p.regex}`);
  }
});

await test('Exact match, whitespace preservation, normalization, and dynamic regex translation', () => {
  const compiled = compileDictionary(loadMergedDictionary());
  assert.equal(translateText('New Conversation', compiled), '新建对话');
  assert.equal(translateText('  Settings  ', compiled), '  设置  ');
  assert.equal(translateText('Tool Execution Policy', compiled), '工具执行策略');
  assert.equal(translateText('Tool execution policy', compiled), '工具执行策略');
  assert.equal(translateText('Interface Layout:', compiled), '界面布局：');
  assert.equal(translateText('Browser actuation rules', compiled), '浏览器操作规则');
  assert.equal(translateText('AI Credit Overages', compiled), 'AI 额度超额计费');
  assert.equal(translateText('Inherit Global', compiled), '继承全局设置');
  assert.equal(translateText('Prevent your computer from sleeping while agents are running.', compiled), '智能体运行期间阻止电脑进入休眠状态。');
  assert.equal(translateText('Thought for 12.5s', compiled), '已思考 12.5 秒');
  assert.equal(translateText('3 files changed', compiled), '3 个文件已更改');
  assert.equal(translateText('5 mins ago', compiled), '5 分钟前');
  assert.equal(translateText('Step 2 of 4', compiled), '第 2 / 4 步');
  assert.equal(translateText('Turn 2 of 5', compiled), '第 2 / 5 轮');
  assert.equal(translateText('Resets in 2h 30m', compiled), '2 小时 30 分钟后重置');
  assert.equal(translateText('Resets in 1d 4h', compiled), '1 天 4 小时后重置');
  assert.equal(translateText('85% remaining', compiled), '剩余 85%');
  assert.equal(translateText('Already 中文 text', compiled), null);

  // Settings localization & developer-term clarity + mixed CJK+English dynamic patterns
  assert.equal(translateText('Hooks', compiled), '钩子 (Hooks)');
  assert.equal(translateText('Manage Hooks', compiled), '管理 Hooks');
  assert.equal(translateText('Token Usage', compiled), 'Token 用量');
  assert.equal(translateText('Turbo', compiled), '极速模式');
  assert.equal(translateText('Sidecars', compiled), '辅助服务 (Sidecars)');
  assert.equal(translateText('Queued messages', compiled), '排队消息');
  assert.equal(translateText('Context and quota indicator', compiled), '上下文与配额指示器');
  assert.equal(translateText('Outside of folders file access policy', compiled), '工作目录外文件访问策略');
  assert.equal(translateText('Clear Browsing Data?', compiled), '确定清除浏览数据？');
  assert.equal(translateText('Manage Antigravity app settings.', compiled), '管理 Antigravity 应用设置。');
  assert.equal(translateText('Allowed in 我的项目', compiled), '允许于 我的项目');
  assert.equal(translateText('Conversation: 股票形态搜索', compiled), '对话：股票形态搜索');
  assert.equal(translateText('No settings match “主题”', compiled), '未找到与 "主题" 匹配的设置');
  assert.equal(translateText('Low contrast ratio (2.4:1). Text may be hard to read.', compiled), '对比度偏低（2.4:1），文字可能难以辨认。');
});

await test('DOM translation isolates code/prose blocks & supports lossless toggle + hot-reload', () => {
  const { MockElement, document, window } = makeMockDom();
  const btn = new MockElement('button', { title: 'New Conversation' }).append('New Conversation');
  const input = new MockElement('input', { placeholder: 'Ask anything...' });
  const codeBlock = new MockElement('pre').append(
    new MockElement('code').append('New Conversation')
  );
  const monaco = new MockElement('div', { class: 'monaco-editor' }).append(
    new MockElement('span').append('Settings')
  );
  const prose = new MockElement('div', { class: 'prose' }).append(
    new MockElement('p').append('Settings')
  );
  document.body.append(btn, input, codeBlock, monaco, prose);

  const engine = createEngine(loadMergedDictionary(), {
    document,
    window,
    enabled: true,
    showFloatingButton: false,
  });
  engine.start();

  // UI elements translated
  assert.equal(btn.childNodes[0].nodeValue, '新建对话');
  assert.equal(btn.getAttribute('title'), '新建对话');
  assert.equal(input.getAttribute('placeholder'), '输入任何问题或指令...');

  // Code blocks, Monaco editor, and prose strictly untouched
  assert.equal(codeBlock.childNodes[0].childNodes[0].nodeValue, 'New Conversation');
  assert.equal(monaco.childNodes[0].childNodes[0].nodeValue, 'Settings');
  assert.equal(prose.childNodes[0].childNodes[0].nodeValue, 'Settings');

  // Toggle OFF -> lossless restore
  engine.setEnabled(false);
  assert.equal(btn.childNodes[0].nodeValue, 'New Conversation');
  assert.equal(btn.getAttribute('title'), 'New Conversation');
  assert.equal(input.getAttribute('placeholder'), 'Ask anything...');

  // Toggle ON -> re-applies cleanly
  engine.setEnabled(true);
  assert.equal(btn.childNodes[0].nodeValue, '新建对话');

  // Hot-reload custom override
  engine.updateDict({ exact: { 'New Conversation': '开启新会话' }, patterns: [] });
  assert.equal(btn.childNodes[0].nodeValue, '开启新会话');
});

await test('Model selector keeps English model names, effort suffixes, and status badges untranslated', () => {
  const { MockElement, document, window } = makeMockDom();
  const trigger = new MockElement('button', {
    'data-testid': 'model-selector-trigger',
    'aria-label': 'Select model, current: Claude Opus 5.5 Medium',
  }).append(
    new MockElement('span').append('Claude Opus 5.5', new MockElement('span').append(' Medium'))
  );

  const panel = new MockElement('div', { 'data-testid': 'model-selector-panel' });
  const header = new MockElement('div', { 'data-testid': 'model-selector-header' }).append('Models');
  const modelBase = new MockElement('span', {
    'data-testid': 'model-selector-effort-group',
    'data-model-base': 'Gemini 4 Neon',
  }).append('Gemini 4 Neon');
  const modelEffort = new MockElement('span').append('Medium');
  const newBadge = new MockElement('span').append('New');
  const betaBadge = new MockElement('span').append('Beta');
  const row = new MockElement('div', { role: 'menuitem' }).append(
    new MockElement('span').append(modelBase, modelEffort, newBadge, betaBadge)
  );
  panel.append(header, row);

  // Regular UI outside the model selector should still translate
  const outsideNew = new MockElement('button').append('New');
  const outsideMedium = new MockElement('span').append('Medium');
  document.body.append(trigger, panel, outsideNew, outsideMedium);

  const engine = createEngine(loadMergedDictionary(), {
    document,
    window,
    enabled: true,
    showFloatingButton: false,
  });
  engine.start();

  assert.equal(trigger.childNodes[0].childNodes[0].nodeValue, 'Claude Opus 5.5');
  assert.equal(trigger.childNodes[0].childNodes[1].childNodes[0].nodeValue, ' Medium');
  assert.equal(trigger.getAttribute('aria-label'), '选择模型（当前：Claude Opus 5.5 Medium）');
  assert.equal(header.childNodes[0].nodeValue, '模型');
  assert.equal(modelBase.childNodes[0].nodeValue, 'Gemini 4 Neon');
  assert.equal(modelEffort.childNodes[0].nodeValue, 'Medium');
  assert.equal(newBadge.childNodes[0].nodeValue, 'New');
  assert.equal(betaBadge.childNodes[0].nodeValue, 'Beta');
  assert.equal(outsideNew.childNodes[0].nodeValue, '新建');
  assert.equal(outsideMedium.childNodes[0].nodeValue, '中');
});

await test('Target URL filter matches Antigravity Hub UI and skips external sites', () => {
  assert.equal(
    isAntigravityUiTarget({
      type: 'page',
      url: 'https://127.0.0.1:53870/',
      webSocketDebuggerUrl: 'ws://127.0.0.1:19222/devtools/page/1',
    }),
    true
  );
  assert.equal(
    isAntigravityUiTarget({
      type: 'page',
      url: 'https://github.com/google',
      webSocketDebuggerUrl: 'ws://127.0.0.1:19222/devtools/page/2',
    }),
    false
  );
  assert.equal(
    isAntigravityUiTarget({
      type: 'page',
      url: 'devtools://devtools/bundled/inspector.html',
      webSocketDebuggerUrl: 'ws://127.0.0.1:19222/devtools/page/3',
    }),
    false
  );
});

await test('Auto-discovers local Antigravity.exe installation', () => {
  const cfg = loadConfig();
  const exe = findAntigravityExe(cfg.antigravityPath);
  assert.ok(exe && fs.existsSync(exe), `Antigravity.exe not found (got: ${exe})`);
});

await test('Daemon local control API responds to /api/status, /api/toggle, /api/reload-dict', async () => {
  const testPort = 29223;
  const daemon = new LocalizationDaemon({
    ...loadConfig(),
    debugPort: 29222,
    controlPort: testPort,
  });
  const ok = await daemon.startControlServer();
  assert.equal(ok, true);

  try {
    const statusRes = await fetch(`http://127.0.0.1:${testPort}/api/status`).then((r) => r.json());
    assert.equal(statusRes.ok, true);
    assert.equal(statusRes.enabled, true);
    assert.ok(statusRes.dictStats.exactCount >= 250);

    const toggleRes = await fetch(`http://127.0.0.1:${testPort}/api/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: false }),
    }).then((r) => r.json());
    assert.equal(toggleRes.ok, true);
    assert.equal(toggleRes.enabled, false);

    const reloadRes = await fetch(`http://127.0.0.1:${testPort}/api/reload-dict`, {
      method: 'POST',
    }).then((r) => r.json());
    assert.equal(reloadRes.ok, true);
    assert.ok(reloadRes.exactCount >= 250);

    const reloadWinRes = await fetch(`http://127.0.0.1:${testPort}/api/reload-window`, {
      method: 'POST',
    }).then((r) => r.json());
    assert.equal(reloadWinRes.ok, true);
    assert.equal(reloadWinRes.reloadedWindows, 0);
  } finally {
    daemon.httpServer.close();
  }
});

await test('Injector runtime reports version 1.3.0 and destroys cleanly', () => {
  const dict = loadMergedDictionary();
  const { document, window } = makeMockDom();
  const engine = createEngine(dict, {
    document,
    window,
    enabled: true,
    showFloatingButton: false,
    showWindowToolbar: false,
  });
  assert.equal(engine.version, '1.3.0');
  engine.start();
  engine.destroy();
  assert.equal(engine.getStats().trackedTextNodes, 0);
});

await test('Permanent shortcut installer: Install -> Status -> Uninstall round-trip in isolated temp dir', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-zh-test-'));
  const ps1 = path.join(ROOT_DIR, 'src', 'install-shortcuts.ps1');
  const backupFile = path.join(ROOT_DIR, 'backup-shortcuts.json');
  const hadRealBackup = fs.existsSync(backupFile);
  const savedRealBackup = hadRealBackup ? fs.readFileSync(backupFile) : null;

  try {
    // Create a mock original Antigravity.lnk in tmpDir
    const lnkPath = path.join(tmpDir, 'Antigravity.lnk');
    execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        `$ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut('${lnkPath}'); $sc.TargetPath = 'C:\\Windows\\notepad.exe'; $sc.Arguments = '--orig'; $sc.Save()`,
      ],
      { stdio: 'pipe' }
    );

    if (hadRealBackup) fs.unlinkSync(backupFile);

    // 1. Install
    execFileSync(
      'powershell',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1, '-Action', 'Install', '-ShortcutDirs', tmpDir],
      { stdio: 'pipe' }
    );

    // 2. Verify Status == installed
    const statusJson = execFileSync(
      'powershell',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1, '-Action', 'Status', '-ShortcutDirs', tmpDir],
      { encoding: 'utf8' }
    ).trim();
    const status = JSON.parse(statusJson);
    assert.equal(status.installed, true);
    assert.equal(status.patchedCount, 1);

    // 3. Uninstall & verify exact original target/arguments restored
    execFileSync(
      'powershell',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1, '-Action', 'Uninstall', '-ShortcutDirs', tmpDir],
      { stdio: 'pipe' }
    );

    const restoredJson = execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        `$ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut('${lnkPath}'); [PSCustomObject]@{target=$sc.TargetPath;args=$sc.Arguments} | ConvertTo-Json -Compress`,
      ],
      { encoding: 'utf8' }
    ).trim();
    const restored = JSON.parse(restoredJson);
    assert.equal(restored.target.toLowerCase(), 'c:\\windows\\notepad.exe');
    assert.equal(restored.args, '--orig');
  } finally {
    if (hadRealBackup && savedRealBackup) {
      fs.writeFileSync(backupFile, savedRealBackup);
    } else if (fs.existsSync(backupFile)) {
      fs.unlinkSync(backupFile);
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

console.log(`\nAll ${passed} tests finished (ROOT_DIR=${path.basename(ROOT_DIR)}).`);
