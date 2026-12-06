/**
 * Antigravity 2.0 Non-Invasive In-Page DOM Localization Runtime
 * Injected externally via Chrome DevTools Protocol (CDP).
 * Zero modification to Antigravity binaries or files.
 */
(function installAntigravityZhRuntime(globalObj) {
  'use strict';

  const RUNTIME_VERSION = '1.3.0';
  const PILL_HOST_ID = 'agy-zh-pill-host';
  const TOOLBAR_HOST_ID = 'agy-zh-toolbar-host';
  const STORAGE_POS_KEY = '__agy_zh_pill_pos__';
  const STORAGE_TOOLBAR_POS_KEY = '__agy_zh_toolbar_pos__';
  const STORAGE_ENABLED_KEY = '__agy_zh_enabled__';
  const ATTRS_TO_TRANSLATE = [
    'placeholder',
    'title',
    'aria-label',
    'aria-description',
    'data-tooltip',
    'data-tooltip-content',
  ];

  function normalizeLookupText(str) {
    return str
      .replace(/\u00a0/g, ' ')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/\u2026/g, '...')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const SKIP_TAGS = new Set([
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'PRE',
    'CODE',
    'KBD',
    'SAMP',
    'VAR',
    'SVG',
    'PATH',
    'MATH',
    'TEXTAREA',
    'INPUT',
    'CANVAS',
    'VIDEO',
    'AUDIO',
    'IFRAME',
  ]);

  const SKIP_ANCESTOR_SELECTOR = [
    'pre',
    'code',
    'kbd',
    'samp',
    'svg',
    '.monaco-editor',
    '.xterm',
    '.cm-editor',
    '.CodeMirror',
    '[data-code-block]',
    '[data-agy-zh-ignore]',
    '[contenteditable="true"]',
    '[role="textbox"]',
    '.markdown-body',
    '.prose',
    '[data-message-content]',
    '#' + PILL_HOST_ID,
    '#' + TOOLBAR_HOST_ID,
  ].join(',');

  function compileDictionary(rawDict) {
    const exact = new Map();
    const exactLower = new Map();
    const patterns = [];

    if (rawDict && rawDict.exact && typeof rawDict.exact === 'object') {
      for (const [k, v] of Object.entries(rawDict.exact)) {
        if (typeof k === 'string' && typeof v === 'string' && k.trim()) {
          const key = normalizeLookupText(k);
          if (!key) continue;
          exact.set(key, v);
          const lower = key.toLowerCase();
          if (!exactLower.has(lower)) {
            exactLower.set(lower, v);
          }
        }
      }
    }

    if (rawDict && Array.isArray(rawDict.patterns)) {
      for (const item of rawDict.patterns) {
        if (!item || typeof item.regex !== 'string' || typeof item.replace !== 'string') {
          continue;
        }
        try {
          patterns.push({
            re: new RegExp(item.regex, item.flags || ''),
            replace: item.replace,
          });
        } catch {
          // Ignore malformed user regexes cleanly
        }
      }
    }

    return { exact, exactLower, patterns };
  }

  function lookupExact(candidate, compiled) {
    let translated = compiled.exact.get(candidate);
    if (translated !== undefined) return translated;

    if (candidate.length <= 1200) {
      // Safe case-insensitive fallback for multi-word UI strings, Title Case, or ALL CAPS labels
      // (avoids touching bare all-lowercase single code tokens like "git" or "json")
      const isSafeCaseInsensitive =
        candidate.includes(' ') ||
        candidate === candidate.toUpperCase() ||
        /^[A-Z]/.test(candidate);
      if (isSafeCaseInsensitive) {
        translated = compiled.exactLower.get(candidate.toLowerCase());
        if (translated !== undefined) return translated;
      }
    }
    return undefined;
  }

  function translateText(raw, compiled) {
    if (typeof raw !== 'string' || !raw) return null;
    const normalized = normalizeLookupText(raw);
    if (!normalized || normalized.length > 1200) return null;

    // Fast skip: purely numeric/punctuation/CJK without any ASCII letters
    if (!/[A-Za-z]/.test(normalized)) return null;

    const hasCjk = /[\u4e00-\u9fff]/.test(normalized);
    let translated;

    if (!hasCjk) {
      translated = lookupExact(normalized, compiled);

      // Trailing punctuation fallbacks (e.g. "Theme:", "Loading...", "Keep computer awake.", "Clear Browsing Data?")
      if (translated === undefined && normalized.endsWith(':') && normalized.length > 2) {
        const base = lookupExact(normalized.slice(0, -1).trim(), compiled);
        if (base !== undefined) {
          translated = base.endsWith('：') ? base : base + '：';
        }
      }

      if (translated === undefined && normalized.endsWith('...') && normalized.length > 4) {
        const base = lookupExact(normalized.slice(0, -3).trim(), compiled);
        if (base !== undefined) {
          translated = base.endsWith('...') ? base : base + '...';
        }
      }

      if (translated === undefined && normalized.endsWith('.') && !normalized.endsWith('...') && normalized.length > 4) {
        const base = lookupExact(normalized.slice(0, -1).trim(), compiled);
        if (base !== undefined) {
          translated = /[。！？]$/.test(base) ? base : base + '。';
        }
      }

      if (translated === undefined && normalized.endsWith('?') && normalized.length > 4) {
        const base = lookupExact(normalized.slice(0, -1).trim(), compiled);
        if (base !== undefined) {
          translated = base.endsWith('？') ? base : base + '？';
        }
      }
    }

    if (translated === undefined) {
      for (let i = 0; i < compiled.patterns.length; i++) {
        const p = compiled.patterns[i];
        if (p.re.test(normalized)) {
          translated = normalized.replace(p.re, p.replace);
          break;
        }
      }
    }

    if (translated === undefined || translated === normalized) {
      return null;
    }

    // Preserve leading and trailing whitespace
    const leading = raw.match(/^\s*/)[0];
    const trailing = raw.match(/\s*$/)[0];
    return leading + translated + trailing;
  }

  function isSkippedElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (SKIP_TAGS.has(el.tagName)) return true;
    try {
      if (el.closest && el.closest(SKIP_ANCESTOR_SELECTOR)) {
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  // Model names (e.g. "Claude Opus 5.5 Medium", "Gemini 4 Neon High") are English
  // product names: keep the name AND its effort suffix untranslated.
  const MODEL_LABEL_SELECTOR = [
    '[data-testid="model-selector-trigger"]',
    '[data-testid="model-selector-effort-group"]',
    '[data-testid$="-model"][data-testid^="model-selector"]',
    '[data-model-base]',
  ].join(',');
  const MODEL_BASE_SELECTOR = '[data-testid="model-selector-effort-group"],[data-model-base]';
  const MODEL_PANEL_SELECTOR = '[data-testid^="model-selector"]';
  const EFFORT_WORD_RE = /^(Minimal|Low|Medium|High|Max|Extra High|xHigh|Thinking|Fast)$/i;
  const MODEL_BADGE_WORD_RE = /^(New|Beta|Preview|Experimental|Recommended|Deprecated|Legacy|Notice|Leaving Soon)$/i;

  function isModelLabelText(el, text) {
    if (!el || el.nodeType !== 1 || !el.closest) return false;
    try {
      if (el.closest(MODEL_LABEL_SELECTOR)) return true;
      const word = normalizeLookupText(text || '');
      if (!word) return false;
      if (EFFORT_WORD_RE.test(word)) {
        // Effort suffix rendered as a sibling right after the model name span
        const prev = el.previousElementSibling;
        if (prev && prev.matches && prev.matches(MODEL_BASE_SELECTOR)) return true;
        // Effort options inside the model selector menu
        if (el.closest(MODEL_PANEL_SELECTOR)) return true;
      }
      // Status badges (e.g. "New", "Beta", "Preview") inside the model selector menu
      if (MODEL_BADGE_WORD_RE.test(word) && el.closest(MODEL_PANEL_SELECTOR)) {
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  function createEngine(initialDict, options = {}) {
    const doc = options.document || globalObj.document;
    const win = options.window || globalObj;

    let compiled = compileDictionary(initialDict);
    let enabled =
      typeof options.enabled === 'boolean'
        ? options.enabled
        : loadSavedEnabled(win, true);
    let showFloatingButton =
      typeof options.showFloatingButton === 'boolean'
        ? options.showFloatingButton
        : true;
    let showWindowToolbar =
      typeof options.showWindowToolbar === 'boolean'
        ? options.showWindowToolbar
        : true;

    // Track original text & last applied translation for lossless toggle + React safety
    const textOriginals = new WeakMap(); // Text -> { orig, applied }
    const attrOriginals = new WeakMap(); // Element -> Map<attrName, { orig, applied }>
    const trackedTextNodes = new Set();
    const trackedAttrElements = new Set();
    const observedRoots = new WeakSet();
    const activeObservers = [];

    let isMutating = false;
    let scanScheduled = false;
    let pillUpdateFn = null;

    function loadSavedEnabled(w, fallback) {
      try {
        const val = w.localStorage && w.localStorage.getItem(STORAGE_ENABLED_KEY);
        if (val === '0') return false;
        if (val === '1') return true;
      } catch {
        // Ignore storage errors
      }
      return fallback;
    }

    function saveEnabled(val) {
      try {
        if (win.localStorage) {
          win.localStorage.setItem(STORAGE_ENABLED_KEY, val ? '1' : '0');
        }
      } catch {
        // Ignore storage errors
      }
    }

    function processTextNode(node) {
      if (!node || node.nodeType !== 3) return;
      const parent = node.parentElement;
      if (!parent || isSkippedElement(parent)) return;

      const current = node.nodeValue;
      const record = textOriginals.get(node);

      if (!enabled) {
        if (record && current === record.applied && current !== record.orig) {
          isMutating = true;
          try {
            node.nodeValue = record.orig;
          } finally {
            isMutating = false;
          }
        }
        return;
      }

      // If React updated the node to a brand-new string, refresh the original
      const sourceText =
        record && current === record.applied ? record.orig : current;

      const translated = isModelLabelText(parent, sourceText)
        ? null
        : translateText(sourceText, compiled);
      if (translated !== null) {
        textOriginals.set(node, { orig: sourceText, applied: translated });
        trackedTextNodes.add(node);
        if (current !== translated) {
          isMutating = true;
          try {
            node.nodeValue = translated;
          } finally {
            isMutating = false;
          }
        }
      } else if (record && current === record.applied && current !== record.orig) {
        // Dictionary entry was removed on hot-reload -> restore original
        isMutating = true;
        try {
          node.nodeValue = record.orig;
        } finally {
          isMutating = false;
        }
        textOriginals.delete(node);
      }
    }

    function processElementAttrs(el) {
      if (!el || el.nodeType !== 1) return;
      if (el.id === PILL_HOST_ID) return;
      // Note: INPUT and TEXTAREA still get placeholder/title/aria-label translated!
      if (
        el.tagName !== 'INPUT' &&
        el.tagName !== 'TEXTAREA' &&
        isSkippedElement(el)
      ) {
        return;
      }

      let attrMap = attrOriginals.get(el);

      for (let i = 0; i < ATTRS_TO_TRANSLATE.length; i++) {
        const attr = ATTRS_TO_TRANSLATE[i];
        if (!el.hasAttribute(attr)) continue;
        const current = el.getAttribute(attr);
        const record = attrMap ? attrMap.get(attr) : undefined;

        if (!enabled) {
          if (record && current === record.applied && current !== record.orig) {
            isMutating = true;
            try {
              el.setAttribute(attr, record.orig);
            } finally {
              isMutating = false;
            }
          }
          continue;
        }

        const sourceText =
          record && current === record.applied ? record.orig : current;
        const translated = translateText(sourceText, compiled);
        if (translated !== null) {
          if (!attrMap) {
            attrMap = new Map();
            attrOriginals.set(el, attrMap);
          }
          attrMap.set(attr, { orig: sourceText, applied: translated });
          trackedAttrElements.add(el);
          if (current !== translated) {
            isMutating = true;
            try {
              el.setAttribute(attr, translated);
            } finally {
              isMutating = false;
            }
          }
        } else if (record && current === record.applied && current !== record.orig) {
          isMutating = true;
          try {
            el.setAttribute(attr, record.orig);
          } finally {
            isMutating = false;
          }
          attrMap.delete(attr);
        }
      }
    }

    function walkAndProcess(root) {
      if (!root) return;

      if (root.nodeType === 3) {
        processTextNode(root);
        return;
      }

      if (root.nodeType === 1) {
        if (root.id === PILL_HOST_ID) return;
        processElementAttrs(root);
        if (root.shadowRoot && !observedRoots.has(root.shadowRoot)) {
          observeRoot(root.shadowRoot);
        }
        if (root.shadowRoot) {
          walkAndProcess(root.shadowRoot);
        }
        if (root.tagName === 'IFRAME') {
          try {
            const frameWin = root.contentWindow;
            const frameDoc = root.contentDocument;
            if (
              frameWin &&
              frameDoc &&
              frameDoc.body &&
              win.location &&
              frameWin.location &&
              frameWin.location.origin === win.location.origin
            ) {
              if (!observedRoots.has(frameDoc.body)) {
                observeRoot(frameDoc.body);
              }
              walkAndProcess(frameDoc.body);
            }
          } catch {
            // Cross-origin iframe (e.g. external browser preview) -> skip safely
          }
          return;
        }
        if (
          root.tagName !== 'INPUT' &&
          root.tagName !== 'TEXTAREA' &&
          isSkippedElement(root)
        ) {
          return;
        }
      }

      const childNodes = root.childNodes;
      if (!childNodes) return;
      for (let i = 0; i < childNodes.length; i++) {
        walkAndProcess(childNodes[i]);
      }
    }

    function scheduleFullScan() {
      if (scanScheduled) return;
      scanScheduled = true;
      const run = () => {
        scanScheduled = false;
        if (doc && doc.body) {
          walkAndProcess(doc.body);
        }
      };
      if (typeof win.requestAnimationFrame === 'function') {
        win.requestAnimationFrame(run);
      } else {
        setTimeout(run, 16);
      }
    }

    function observeRoot(root) {
      if (!root || observedRoots.has(root) || typeof win.MutationObserver !== 'function') {
        return;
      }
      observedRoots.add(root);

      const observer = new win.MutationObserver((mutations) => {
        if (isMutating || !enabled) return;
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (m.type === 'characterData') {
            processTextNode(m.target);
          } else if (m.type === 'attributes') {
            processElementAttrs(m.target);
          } else if (m.type === 'childList') {
            for (let j = 0; j < m.addedNodes.length; j++) {
              walkAndProcess(m.addedNodes[j]);
            }
          }
        }
      });

      observer.observe(root, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ATTRS_TO_TRANSLATE,
      });
      activeObservers.push(observer);
    }

    function restoreAll() {
      isMutating = true;
      try {
        for (const node of trackedTextNodes) {
          const rec = textOriginals.get(node);
          if (rec && node.nodeValue === rec.applied) {
            node.nodeValue = rec.orig;
          }
        }
        for (const el of trackedAttrElements) {
          const map = attrOriginals.get(el);
          if (!map) continue;
          for (const [attr, rec] of map.entries()) {
            if (el.getAttribute(attr) === rec.applied) {
              el.setAttribute(attr, rec.orig);
            }
          }
        }
      } finally {
        isMutating = false;
      }
    }

    function setEnabled(nextState) {
      const target = Boolean(nextState);
      if (enabled === target) {
        if (pillUpdateFn) pillUpdateFn();
        return enabled;
      }
      enabled = target;
      saveEnabled(enabled);
      if (!enabled) {
        restoreAll();
      } else if (doc && doc.body) {
        walkAndProcess(doc.body);
      }
      if (pillUpdateFn) pillUpdateFn();
      return enabled;
    }

    function updateDict(nextRawDict) {
      // Restore originals first so removed keys don't stay stale
      if (enabled) {
        restoreAll();
      }
      compiled = compileDictionary(nextRawDict);
      if (enabled && doc && doc.body) {
        walkAndProcess(doc.body);
      }
      return {
        exactCount: compiled.exact.size,
        patternCount: compiled.patterns.length,
      };
    }

    function collectUntranslated() {
      if (!doc || !doc.body) return [];
      const candidates = new Set();

      const looksLikeUiEnglish = (str) => {
        if (!str) return false;
        const s = normalizeLookupText(str);
        if (s.length < 2 || s.length > 220) return false;
        if (/[\u4e00-\u9fff]/.test(s)) return false;
        if (!/[A-Za-z]{2,}/.test(s)) return false;
        // Skip URLs, file paths, emails, code-like snake/camel identifiers
        if (/^(https?:\/\/|file:\/\/|[A-Za-z]:\\|\/)/i.test(s)) return false;
        if (/@.*\./.test(s)) return false;
        if (/\.[a-z0-9]{1,5}$/i.test(s) && !s.endsWith('...')) return false;
        if (/^[a-z0-9_./:-]+$/.test(s) && /[_/:]/.test(s)) return false;
        return true;
      };

      const scanNode = (node) => {
        if (!node) return;
        if (node.nodeType === 3) {
          const parent = node.parentElement;
          if (!parent || isSkippedElement(parent)) return;
          const rec = textOriginals.get(node);
          const txt = rec && node.nodeValue === rec.applied ? rec.orig : node.nodeValue;
          if (isModelLabelText(parent, txt)) return;
          if (looksLikeUiEnglish(txt) && translateText(txt, compiled) === null) {
            candidates.add(normalizeLookupText(txt));
          }
          return;
        }
        if (node.nodeType === 1) {
          if (node.id === PILL_HOST_ID || node.id === TOOLBAR_HOST_ID) return;
          if (
            node.tagName === 'INPUT' ||
            node.tagName === 'TEXTAREA' ||
            !isSkippedElement(node)
          ) {
            const attrMap = attrOriginals.get(node);
            for (const attr of ATTRS_TO_TRANSLATE) {
              if (!node.hasAttribute(attr)) continue;
              const cur = node.getAttribute(attr);
              const rec = attrMap ? attrMap.get(attr) : undefined;
              const v = rec && cur === rec.applied ? rec.orig : cur;
              if (looksLikeUiEnglish(v) && translateText(v, compiled) === null) {
                candidates.add(normalizeLookupText(v));
              }
            }
          }
          if (node.shadowRoot) {
            scanNode(node.shadowRoot);
          }
          if (
            node.tagName !== 'INPUT' &&
            node.tagName !== 'TEXTAREA' &&
            isSkippedElement(node)
          ) {
            return;
          }
        }
        const children = node.childNodes;
        if (!children) return;
        for (let i = 0; i < children.length; i++) {
          scanNode(children[i]);
        }
      };

      scanNode(doc.body);
      return Array.from(candidates).sort();
    }

    function mountFloatingPill() {
      if (!showFloatingButton || !doc || !doc.body || typeof doc.createElement !== 'function') return;
      if (doc.getElementById(PILL_HOST_ID)) return;

      const host = doc.createElement('div');
      host.id = PILL_HOST_ID;
      host.setAttribute('data-agy-zh-ignore', '1');
      host.style.cssText =
        'position:fixed;right:18px;bottom:18px;z-index:2147483647;user-select:none;';

      // Restore saved drag position if available
      try {
        const saved = win.localStorage && win.localStorage.getItem(STORAGE_POS_KEY);
        if (saved) {
          const pos = JSON.parse(saved);
          if (typeof pos.left === 'number' && typeof pos.top === 'number') {
            host.style.right = 'auto';
            host.style.bottom = 'auto';
            host.style.left = Math.max(8, Math.min(pos.left, win.innerWidth - 80)) + 'px';
            host.style.top = Math.max(8, Math.min(pos.top, win.innerHeight - 40)) + 'px';
          }
        }
      } catch {
        // Ignore
      }

      const shadow = host.attachShadow({ mode: 'closed' });
      shadow.innerHTML = `
        <style>
          .pill {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 5px 11px;
            border-radius: 999px;
            background: rgba(24, 24, 28, 0.86);
            color: #f4f4f5;
            border: 1px solid rgba(255, 255, 255, 0.14);
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
            backdrop-filter: blur(10px);
            font-family: "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
            transition: transform 0.15s ease, background 0.15s ease, opacity 0.15s ease;
            opacity: 0.78;
          }
          .pill:hover {
            opacity: 1;
            background: rgba(32, 32, 38, 0.96);
            transform: translateY(-1px);
          }
          .dot {
            width: 7px;
            height: 7px;
            border-radius: 50%;
            background: #22c55e;
            box-shadow: 0 0 8px rgba(34, 197, 94, 0.75);
          }
          .pill.off .dot {
            background: #71717a;
            box-shadow: none;
          }
          .label {
            letter-spacing: 0.2px;
          }
        </style>
        <div class="pill" title="点击切换中/英（拖动可移动，右键隐藏）">
          <span class="dot"></span>
          <span class="label">中</span>
        </div>
      `;

      const pill = shadow.querySelector('.pill');
      const label = shadow.querySelector('.label');

      const updatePill = () => {
        if (enabled) {
          pill.classList.remove('off');
          label.textContent = '中';
        } else {
          pill.classList.add('off');
          label.textContent = 'EN';
        }
      };
      pillUpdateFn = updatePill;
      updatePill();

      let dragState = null;
      pill.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        const rect = host.getBoundingClientRect();
        dragState = {
          startX: e.clientX,
          startY: e.clientY,
          origLeft: rect.left,
          origTop: rect.top,
          moved: false,
        };
        pill.setPointerCapture(e.pointerId);
      });

      pill.addEventListener('pointermove', (e) => {
        if (!dragState) return;
        const dx = e.clientX - dragState.startX;
        const dy = e.clientY - dragState.startY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
          dragState.moved = true;
          host.style.right = 'auto';
          host.style.bottom = 'auto';
          host.style.left = Math.max(8, Math.min(dragState.origLeft + dx, win.innerWidth - 72)) + 'px';
          host.style.top = Math.max(8, Math.min(dragState.origTop + dy, win.innerHeight - 36)) + 'px';
        }
      });

      pill.addEventListener('pointerup', (e) => {
        if (!dragState) return;
        const wasMoved = dragState.moved;
        dragState = null;
        if (wasMoved) {
          try {
            const rect = host.getBoundingClientRect();
            win.localStorage &&
              win.localStorage.setItem(
                STORAGE_POS_KEY,
                JSON.stringify({ left: rect.left, top: rect.top })
              );
          } catch {
            // Ignore
          }
        } else {
          setEnabled(!enabled);
        }
      });

      pill.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        host.style.display = 'none';
      });

      doc.body.appendChild(host);
    }

    function mountWindowToolbar() {
      if (!showWindowToolbar || !doc || !doc.body || typeof doc.createElement !== 'function') return;
      if (doc.getElementById(TOOLBAR_HOST_ID)) return;

      const DEFAULT_LEFT = 108;
      const DEFAULT_TOP = 6;
      const host = doc.createElement('div');
      host.id = TOOLBAR_HOST_ID;
      host.setAttribute('data-agy-zh-ignore', '1');
      host.style.cssText =
        `position:fixed;left:${DEFAULT_LEFT}px;top:${DEFAULT_TOP}px;z-index:2147483647;user-select:none;-webkit-app-region:no-drag;app-region:no-drag;`;

      try {
        const saved = win.localStorage && win.localStorage.getItem(STORAGE_TOOLBAR_POS_KEY);
        if (saved) {
          const pos = JSON.parse(saved);
          if (typeof pos.left === 'number' && typeof pos.top === 'number') {
            host.style.left = Math.max(8, Math.min(pos.left, win.innerWidth - 96)) + 'px';
            host.style.top = Math.max(4, Math.min(pos.top, win.innerHeight - 36)) + 'px';
          }
        }
      } catch {
        // Ignore
      }

      const shadow = host.attachShadow({ mode: 'closed' });
      shadow.innerHTML = `
        <style>
          .bar {
            display: inline-flex;
            align-items: center;
            gap: 2px;
            height: 26px;
            padding: 2px 3px;
            border-radius: 9999px;
            background: rgba(245, 245, 247, 0.78);
            border: 0.5px solid rgba(60, 60, 67, 0.16);
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08), 0 1px 2px rgba(0, 0, 0, 0.05);
            backdrop-filter: blur(18px) saturate(180%);
            -webkit-backdrop-filter: blur(18px) saturate(180%);
            font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif;
            font-size: 11.5px;
            font-weight: 500;
            color: #1d1d1f;
            -webkit-app-region: no-drag;
            app-region: no-drag;
          }
          .tbtn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            height: 22px;
            min-width: 24px;
            padding: 0 7px;
            border: 0;
            border-radius: 9999px;
            background: transparent;
            color: inherit;
            font-family: inherit;
            font-size: 11.5px;
            font-weight: 500;
            cursor: pointer;
            transition: background-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
                        color 180ms ease,
                        transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
            -webkit-app-region: no-drag;
            app-region: no-drag;
          }
          .tbtn:hover {
            background: rgba(118, 118, 128, 0.14);
          }
          .tbtn:active {
            transform: scale(0.95);
          }
          .tbtn.is-confirm {
            background: rgba(255, 59, 48, 0.14);
            color: #c9261d;
          }
          .tbtn.is-confirm:hover {
            background: rgba(255, 59, 48, 0.22);
          }
          .tbtn.is-busy {
            color: #0071e3;
          }
          .sep {
            width: 0.5px;
            height: 13px;
            background: rgba(60, 60, 67, 0.18);
            flex-shrink: 0;
          }
          .svg-icon {
            display: block;
            flex-shrink: 0;
          }
          .tbtn.is-spinning .svg-icon {
            animation: agySpin 0.75s linear infinite;
          }
          .tlabel:empty {
            display: none;
          }
          @keyframes agySpin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
          @media (prefers-color-scheme: dark) {
            .bar {
              background: rgba(28, 28, 30, 0.78);
              border-color: rgba(255, 255, 255, 0.14);
              box-shadow: 0 4px 14px rgba(0, 0, 0, 0.36), 0 1px 3px rgba(0, 0, 0, 0.22);
              color: #f5f5f7;
            }
            .tbtn:hover {
              background: rgba(118, 118, 128, 0.28);
            }
            .tbtn.is-confirm {
              background: rgba(255, 69, 58, 0.22);
              color: #ff6961;
            }
            .tbtn.is-confirm:hover {
              background: rgba(255, 69, 58, 0.32);
            }
            .tbtn.is-busy {
              color: #0a84ff;
            }
            .sep {
              background: rgba(255, 255, 255, 0.16);
            }
          }
        </style>
        <div class="bar" title="刷新 / 重启 Antigravity（按住可拖动位置，右键恢复默认位置）">
          <button type="button" class="tbtn" id="agy-tb-reload" title="刷新窗口（重载界面与插件面板）" aria-label="刷新窗口">
            <svg class="svg-icon" width="12.5" height="12.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="23 4 23 10 17 10"></polyline>
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
            </svg>
          </button>
          <span class="sep"></span>
          <button type="button" class="tbtn" id="agy-tb-restart" title="重启 Antigravity（点击两次确认）" aria-label="重启 Antigravity">
            <svg class="svg-icon" width="12.5" height="12.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M18.36 6.64a9 9 0 1 1-12.73 0"></path>
              <line x1="12" y1="2" x2="12" y2="12"></line>
            </svg>
            <span class="tlabel" id="agy-tb-restart-label"></span>
          </button>
        </div>
      `;

      const bar = shadow.querySelector('.bar');
      const reloadBtn = shadow.getElementById('agy-tb-reload');
      const restartBtn = shadow.getElementById('agy-tb-restart');
      const restartLabel = shadow.getElementById('agy-tb-restart-label');

      let dragState = null;
      let suppressClick = false;
      let confirmTimer = null;
      let confirmArmed = false;

      const resetConfirm = () => {
        confirmArmed = false;
        if (confirmTimer) {
          clearTimeout(confirmTimer);
          confirmTimer = null;
        }
        restartBtn.classList.remove('is-confirm', 'is-busy');
        restartLabel.textContent = '';
      };

      bar.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        const rect = host.getBoundingClientRect();
        dragState = {
          startX: e.clientX,
          startY: e.clientY,
          origLeft: rect.left,
          origTop: rect.top,
          moved: false,
        };
        suppressClick = false;
        bar.setPointerCapture(e.pointerId);
      });

      bar.addEventListener('pointermove', (e) => {
        if (!dragState) return;
        const dx = e.clientX - dragState.startX;
        const dy = e.clientY - dragState.startY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
          dragState.moved = true;
          suppressClick = true;
          host.style.left = Math.max(8, Math.min(dragState.origLeft + dx, win.innerWidth - 96)) + 'px';
          host.style.top = Math.max(4, Math.min(dragState.origTop + dy, win.innerHeight - 36)) + 'px';
        }
      });

      bar.addEventListener('pointerup', () => {
        if (!dragState) return;
        const wasMoved = dragState.moved;
        dragState = null;
        if (wasMoved) {
          try {
            const rect = host.getBoundingClientRect();
            win.localStorage &&
              win.localStorage.setItem(
                STORAGE_TOOLBAR_POS_KEY,
                JSON.stringify({ left: rect.left, top: rect.top })
              );
          } catch {
            // Ignore
          }
          setTimeout(() => {
            suppressClick = false;
          }, 50);
        }
      });

      bar.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        host.style.left = DEFAULT_LEFT + 'px';
        host.style.top = DEFAULT_TOP + 'px';
        try {
          win.localStorage && win.localStorage.removeItem(STORAGE_TOOLBAR_POS_KEY);
        } catch {
          // Ignore
        }
      });

      reloadBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (suppressClick) return;
        reloadBtn.classList.add('is-spinning');
        try {
          if (typeof win.__agyZhBridge === 'function') {
            win.__agyZhBridge(JSON.stringify({ action: 'reload' }));
            setTimeout(() => reloadBtn.classList.remove('is-spinning'), 1200);
            return;
          }
        } catch {
          // Fall through to location.reload()
        }
        try {
          win.location && win.location.reload();
        } catch {
          reloadBtn.classList.remove('is-spinning');
        }
      });

      restartBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (suppressClick) return;
        if (!confirmArmed) {
          confirmArmed = true;
          restartBtn.classList.add('is-confirm');
          restartLabel.textContent = '确认重启?';
          confirmTimer = setTimeout(resetConfirm, 3500);
          return;
        }
        if (confirmTimer) {
          clearTimeout(confirmTimer);
          confirmTimer = null;
        }
        confirmArmed = false;
        restartBtn.classList.remove('is-confirm');
        restartBtn.classList.add('is-busy');
        try {
          if (typeof win.__agyZhBridge === 'function') {
            restartLabel.textContent = '重启中...';
            win.__agyZhBridge(JSON.stringify({ action: 'restart' }));
            setTimeout(resetConfirm, 6000);
          } else {
            restartLabel.textContent = '需重启汉化服务';
            setTimeout(resetConfirm, 2200);
          }
        } catch {
          restartLabel.textContent = '重启失败';
          setTimeout(resetConfirm, 2000);
        }
      });

      doc.body.appendChild(host);
    }

    function start() {
      const boot = () => {
        if (!doc || !doc.body) return;
        observeRoot(doc.body);
        if (enabled) {
          walkAndProcess(doc.body);
        }
        mountFloatingPill();
        mountWindowToolbar();
        // Catch late-hydrated React subtrees gently
        setTimeout(() => {
          if (enabled && doc.body) walkAndProcess(doc.body);
        }, 800);
        setTimeout(() => {
          if (enabled && doc.body) walkAndProcess(doc.body);
        }, 2500);
      };

      if (doc && doc.readyState === 'loading') {
        doc.addEventListener('DOMContentLoaded', boot, { once: true });
      } else {
        boot();
      }
    }

    function destroy() {
      restoreAll();
      for (const obs of activeObservers) {
        try {
          obs.disconnect();
        } catch {
          // Ignore
        }
      }
      activeObservers.length = 0;
      try {
        const pillHost = doc && doc.getElementById && doc.getElementById(PILL_HOST_ID);
        if (pillHost && pillHost.parentNode) {
          pillHost.parentNode.removeChild(pillHost);
        }
        const toolbarHost = doc && doc.getElementById && doc.getElementById(TOOLBAR_HOST_ID);
        if (toolbarHost && toolbarHost.parentNode) {
          toolbarHost.parentNode.removeChild(toolbarHost);
        }
      } catch {
        // Ignore
      }
    }

    return {
      version: RUNTIME_VERSION,
      start,
      destroy,
      setEnabled,
      isEnabled: () => enabled,
      updateDict,
      scanNow: () => {
        if (enabled && doc && doc.body) walkAndProcess(doc.body);
      },
      collectUntranslated,
      translateText: (s) => translateText(s, compiled),
      getStats: () => ({
        version: RUNTIME_VERSION,
        enabled,
        exactCount: compiled.exact.size,
        patternCount: compiled.patterns.length,
        trackedTextNodes: trackedTextNodes.size,
        trackedAttrElements: trackedAttrElements.size,
      }),
    };
  }

  // Export for Node.js unit tests
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { compileDictionary, translateText, createEngine };
    return;
  }

  // Browser/Electron runtime entrypoint
  const initPayload = globalObj.__AGY_ZH_BOOTSTRAP__;
  if (!initPayload) return;

  if (globalObj.__AGY_ZH__) {
    if (globalObj.__AGY_ZH__.version === RUNTIME_VERSION) {
      globalObj.__AGY_ZH__.updateDict(initPayload.dict);
      if (typeof initPayload.enabled === 'boolean') {
        globalObj.__AGY_ZH__.setEnabled(initPayload.enabled);
      }
      return;
    }
    try {
      if (typeof globalObj.__AGY_ZH__.destroy === 'function') {
        globalObj.__AGY_ZH__.destroy();
      } else if (typeof globalObj.__AGY_ZH__.setEnabled === 'function') {
        globalObj.__AGY_ZH__.setEnabled(false);
      }
    } catch {
      // Ignore cleanup errors when upgrading from older runtime
    }
  }

  const engine = createEngine(initPayload.dict, {
    enabled: initPayload.enabled,
    showFloatingButton: initPayload.showFloatingButton,
    showWindowToolbar: initPayload.showWindowToolbar,
  });
  globalObj.__AGY_ZH__ = engine;
  engine.start();
})(typeof window !== 'undefined' ? window : globalThis);
