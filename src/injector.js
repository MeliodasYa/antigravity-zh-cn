/**
 * Antigravity 2.0 Non-Invasive In-Page DOM Localization Runtime
 * Injected externally via Chrome DevTools Protocol (CDP).
 * Zero modification to Antigravity binaries or files.
 */
(function installAntigravityZhRuntime(globalObj) {
  'use strict';

  const RUNTIME_VERSION = '1.0.0';
  const PILL_HOST_ID = 'agy-zh-pill-host';
  const STORAGE_POS_KEY = '__agy_zh_pill_pos__';
  const STORAGE_ENABLED_KEY = '__agy_zh_enabled__';
  const ATTRS_TO_TRANSLATE = ['placeholder', 'title', 'aria-label', 'data-tooltip'];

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
  ].join(',');

  function compileDictionary(rawDict) {
    const exact = new Map();
    const exactLower = new Map();
    const patterns = [];

    if (rawDict && rawDict.exact && typeof rawDict.exact === 'object') {
      for (const [k, v] of Object.entries(rawDict.exact)) {
        if (typeof k === 'string' && typeof v === 'string' && k.trim()) {
          const key = k.trim();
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

  function translateText(raw, compiled) {
    if (typeof raw !== 'string' || !raw) return null;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 160) return null;

    // Fast skip: already contains CJK characters or purely numeric/punctuation
    if (/[\u4e00-\u9fff]/.test(trimmed)) return null;
    if (!/[A-Za-z]/.test(trimmed)) return null;

    let translated = compiled.exact.get(trimmed);
    if (translated === undefined && trimmed.length <= 48) {
      // Safe case-insensitive fallback only for short UI labels (e.g. ALL CAPS headers)
      const isAllUpperOrTitle =
        trimmed === trimmed.toUpperCase() || /^[A-Z][a-z]/.test(trimmed);
      if (isAllUpperOrTitle) {
        translated = compiled.exactLower.get(trimmed.toLowerCase());
      }
    }

    if (translated === undefined) {
      for (let i = 0; i < compiled.patterns.length; i++) {
        const p = compiled.patterns[i];
        if (p.re.test(trimmed)) {
          translated = trimmed.replace(p.re, p.replace);
          break;
        }
      }
    }

    if (translated === undefined || translated === trimmed) {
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

    // Track original text & last applied translation for lossless toggle + React safety
    const textOriginals = new WeakMap(); // Text -> { orig, applied }
    const attrOriginals = new WeakMap(); // Element -> Map<attrName, { orig, applied }>
    const trackedTextNodes = new Set();
    const trackedAttrElements = new Set();
    const observedRoots = new WeakSet();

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

      const translated = translateText(sourceText, compiled);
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
      const uiSelector = [
        'button',
        'a',
        'label',
        'nav span',
        'aside span',
        'header span',
        'h1',
        'h2',
        'h3',
        'h4',
        '[role="tab"]',
        '[role="menuitem"]',
        '[role="button"]',
        '[role="option"]',
        '[role="heading"]',
        '[placeholder]',
        '[aria-label]',
        '[title]',
      ].join(',');

      const looksLikeUiEnglish = (str) => {
        if (!str) return false;
        const s = str.trim();
        if (s.length < 2 || s.length > 60) return false;
        if (/[\u4e00-\u9fff]/.test(s)) return false;
        if (!/[A-Za-z]{2,}/.test(s)) return false;
        // Skip URLs, file paths, emails, code-like snake/camel identifiers
        if (/^(https?:\/\/|file:\/\/|[A-Za-z]:\\|\/)/i.test(s)) return false;
        if (/@.*\./.test(s)) return false;
        if (/\.[a-z0-9]{1,5}$/i.test(s) && !s.endsWith('...')) return false;
        if (/^[a-z0-9_./:-]+$/.test(s) && /[_/:]/.test(s)) return false;
        return true;
      };

      const elements = doc.body.querySelectorAll(uiSelector);
      for (let i = 0; i < elements.length; i++) {
        const el = elements[i];
        if (el.id === PILL_HOST_ID || isSkippedElement(el)) continue;

        for (const attr of ATTRS_TO_TRANSLATE) {
          const v = el.getAttribute(attr);
          if (looksLikeUiEnglish(v) && translateText(v, compiled) === null) {
            candidates.add(v.trim());
          }
        }

        // Direct text child only to avoid concatenating huge subtrees
        for (let j = 0; j < el.childNodes.length; j++) {
          const child = el.childNodes[j];
          if (child.nodeType === 3) {
            const txt = child.nodeValue;
            if (looksLikeUiEnglish(txt) && translateText(txt, compiled) === null) {
              candidates.add(txt.trim());
            }
          }
        }
      }

      return Array.from(candidates).sort();
    }

    function mountFloatingPill() {
      if (!showFloatingButton || !doc || !doc.body) return;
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

    function start() {
      const boot = () => {
        if (!doc || !doc.body) return;
        observeRoot(doc.body);
        if (enabled) {
          walkAndProcess(doc.body);
        }
        mountFloatingPill();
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

    return {
      version: RUNTIME_VERSION,
      start,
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
    globalObj.__AGY_ZH__.updateDict(initPayload.dict);
    if (typeof initPayload.enabled === 'boolean') {
      globalObj.__AGY_ZH__.setEnabled(initPayload.enabled);
    }
    return;
  }

  const engine = createEngine(initPayload.dict, {
    enabled: initPayload.enabled,
    showFloatingButton: initPayload.showFloatingButton,
  });
  globalObj.__AGY_ZH__ = engine;
  engine.start();
})(typeof window !== 'undefined' ? window : globalThis);
