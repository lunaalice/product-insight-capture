# 产品洞察收集器 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Chromium browser extension that captures scattered product insights via quick-capture popup, manages them in a panel with tag-based grouping, and uses AI to analyze records into actionable iteration suggestions.

**Architecture:** Pure frontend MV3 extension. Content script provides a Shadow DOM capture popup triggered by keyboard shortcut or right-click menu. Background service worker handles context menu, message routing, and AI API calls. A dedicated panel page provides management and AI analysis. Data stored in chrome.storage.local. AI providers are reused from the translation plugin's provider logic.

**Tech Stack:** Vanilla JS, Manifest V3, Chrome Extensions API, Shadow DOM, chrome.storage.local, fetch + SSE for AI calls.

---

## File Map

| File | Responsibility |
|------|---------------|
| `manifest.json` | MV3 manifest: permissions, content scripts, background, popup, commands, context menus |
| `background/background.js` | Service worker: context menu, message routing, AI analysis, storage CRUD |
| `content/content.js` | Entry point: keyboard shortcut listener, receives right-click trigger |
| `content/capture.js` | Shadow DOM capture popup: form, tag selector, save logic |
| `content/capture.css` | Capture popup styles (inlined into capture.js) |
| `panel/panel.html` | Management + AI analysis panel page |
| `panel/panel.js` | Panel logic: list records, filter by tag, toggle complete, delete, export, AI analysis |
| `panel/panel.css` | Panel styles |
| `popup/popup.html` | Minimal popup with "Open Panel" button |
| `popup/popup.js` | Opens panel.html in new tab |
| `popup/popup.css` | Popup styles |
| `build.js` | Node script to inline capture.css into capture.js |
| `icons/icon16.png` | Extension icon 16x16 |
| `icons/icon48.png` | Extension icon 48x48 |
| `icons/icon128.png` | Extension icon 128x128 |

---

## Task 1: Project Skeleton + Manifest

**Files:**
- Create: `product-insight-capture/manifest.json`
- Create: `product-insight-capture/icons/icon16.png`
- Create: `product-insight-capture/icons/icon48.png`
- Create: `product-insight-capture/icons/icon128.png`

- [ ] **Step 1: Create manifest.json**

```json
{
  "manifest_version": 3,
  "name": "产品洞察收集器",
  "version": "0.1.0",
  "description": "随手记录产品洞察，AI 分析迭代方向",
  "permissions": ["storage", "activeTab", "contextMenus"],
  "background": {
    "service_worker": "background/background.js"
  },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["content/content.js"],
      "css": []
    }
  ],
  "action": {
    "default_popup": "popup/popup.html",
    "default_icon": {
      "16": "icons/icon16.png",
      "48": "icons/icon48.png",
      "128": "icons/icon128.png"
    }
  },
  "icons": {
    "16": "icons/icon16.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png"
  },
  "commands": {
    "capture-insight": {
      "suggested_key": {
        "default": "Alt+N"
      },
      "description": "快速记录洞察"
    }
  },
  "web_accessible_resources": [
    {
      "resources": ["panel/panel.html"],
      "matches": ["<all_urls>"]
    }
  ]
}
```

- [ ] **Step 2: Create placeholder icons**

Create minimal valid PNG icons at 16, 48, 128px (owl icon from translation plugin, or simple colored squares).

- [ ] **Step 3: Create directory structure and stub files**

```bash
mkdir -p product-insight-capture/{background,content,panel,popup,icons}
```

Create stub files with `// placeholder`:
- `background/background.js`
- `content/content.js`
- `content/capture.js`
- `content/capture.css` (empty)
- `panel/panel.html`
- `panel/panel.js`
- `panel/panel.css` (empty)
- `popup/popup.html`
- `popup/popup.js`
- `popup/popup.css` (empty)

- [ ] **Step 4: Commit**

```bash
git add product-insight-capture/
git commit -m "feat: scaffold product insight capture extension"
```

---

## Task 2: Background Service Worker — Context Menu + Storage CRUD

**Files:**
- Modify: `product-insight-capture/background/background.js`

- [ ] **Step 1: Write background.js with context menu, CRUD, and AI analysis**

```js
// background/background.js
const PRESET_TAGS = ['需求', 'Bug', '灵感', '竞品', '反馈', '待办'];

// === Context Menu ===
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'capture-insight',
    title: '记录到洞察',
    contexts: ['selection']
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'capture-insight' && tab) {
    chrome.tabs.sendMessage(tab.id, {
      type: 'openCapture',
      selectedText: info.selectionText,
      sourceUrl: tab.url,
      sourceTitle: tab.title
    });
  }
});

// === Commands ===
chrome.commands.onCommand.addListener((command) => {
  if (command === 'capture-insight') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { type: 'openCapture' });
      }
    });
  }
});

// === Message Handler ===
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'saveRecord') {
    saveRecord(message.record).then(sendResponse).catch(err => sendResponse({ error: err.message }));
    return true;
  }
  if (message.type === 'getRecords') {
    getRecords().then(sendResponse);
    return true;
  }
  if (message.type === 'updateRecord') {
    updateRecord(message.id, message.updates).then(sendResponse);
    return true;
  }
  if (message.type === 'deleteRecord') {
    deleteRecord(message.id).then(sendResponse);
    return true;
  }
  if (message.type === 'deleteCompleted') {
    deleteCompleted().then(sendResponse);
    return true;
  }
  if (message.type === 'getTags') {
    getTags().then(sendResponse);
    return true;
  }
  if (message.type === 'addTag') {
    addTag(message.tag).then(sendResponse);
    return true;
  }
  if (message.type === 'analyzeInsights') {
    analyzeInsights().then(sendResponse).catch(err => sendResponse({ error: err.message }));
    return true;
  }
  if (message.type === 'openPanel') {
    chrome.tabs.create({ url: chrome.runtime.getURL('panel/panel.html') });
    sendResponse({ ok: true });
  }
});

// === CRUD ===
async function getRecords() {
  const data = await chrome.storage.local.get(['insights']);
  return data.insights || [];
}

async function saveRecord(record) {
  const records = await getRecords();
  record.id = generateId();
  record.createdAt = Date.now();
  record.completed = false;
  record.completedAt = null;
  records.unshift(record);
  await chrome.storage.local.set({ insights: records });
  return { ok: true, id: record.id };
}

async function updateRecord(id, updates) {
  const records = await getRecords();
  const idx = records.findIndex(r => r.id === id);
  if (idx === -1) return { error: '记录不存在' };
  Object.assign(records[idx], updates);
  if (updates.completed === true) records[idx].completedAt = Date.now();
  if (updates.completed === false) records[idx].completedAt = null;
  await chrome.storage.local.set({ insights: records });
  return { ok: true };
}

async function deleteRecord(id) {
  const records = await getRecords();
  const filtered = records.filter(r => r.id !== id);
  await chrome.storage.local.set({ insights: filtered });
  return { ok: true };
}

async function deleteCompleted() {
  const records = await getRecords();
  const filtered = records.filter(r => !r.completed);
  await chrome.storage.local.set({ insights: filtered });
  return { ok: true, deleted: records.length - filtered.length };
}

// === Tags ===
async function getTags() {
  const data = await chrome.storage.local.get(['customTags']);
  const customTags = data.customTags || [];
  return [...PRESET_TAGS, ...customTags];
}

async function addTag(tag) {
  const data = await chrome.storage.local.get(['customTags']);
  const customTags = data.customTags || [];
  if (!customTags.includes(tag) && !PRESET_TAGS.includes(tag)) {
    customTags.push(tag);
    await chrome.storage.local.set({ customTags });
  }
  return getTags();
}

// === AI Analysis ===
const ANALYSIS_PROMPT = `你是一个产品策略顾问。以下是我近期收集的零散产品洞察和待办项：

---
%s
---

请从以下 4 个维度进行分析：

1. 主题归类：将这些记录按主题分组，说明每组的核心关注点
2. 优先级排序：按价值和紧迫度排序，标注高/中/低
3. 盲区发现：基于现有记录，指出可能被遗漏的重要方面
4. 迭代建议：输出具体可执行的下一步行动清单

要求：直接给出结论。如果记录太少无法分析，直接说明。`;

// Provider logic (reused from translation plugin — all-in-one in background)
// Same OpenAI compat providers: deepseek, qwen, kimi, mimo, ernie
const PROVIDER_CONFIGS = {
  deepseek: { baseUrl: 'https://api.deepseek.com', defaultModel: 'deepseek-chat' },
  qwen: { baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', defaultModel: 'qwen-turbo' },
  kimi: { baseUrl: 'https://api.moonshot.cn/v1', defaultModel: 'moonshot-v1-8k' },
  mimo: { baseUrl: 'https://api.mimo.com/v1', defaultModel: 'mimo' }
};

async function analyzeInsights() {
  const records = await getRecords();
  const activeRecords = records.filter(r => !r.completed);

  if (activeRecords.length < 2) {
    return { result: '记录太少（少于 2 条），请先积累更多洞察再进行分析。' };
  }

  const recordsText = activeRecords.map(r => {
    const tags = (r.tags || []).join(', ');
    const source = r.sourceUrl ? ` | 来源: ${r.sourceUrl}` : '';
    const date = new Date(r.createdAt).toLocaleDateString('zh-CN');
    return `- [${tags}] ${r.content}${source} (${date})`;
  }).join('\n');

  const prompt = ANALYSIS_PROMPT.replace('%s', recordsText);

  const storage = await chrome.storage.local.get(['activeProvider']);
  const providerKey = storage.activeProvider || 'deepseek';

  const config = await chrome.storage.local.get([
    `${providerKey}_apiKey`, `${providerKey}_model`, `${providerKey}_baseUrl`
  ]);

  const apiKey = config[`${providerKey}_apiKey`];
  if (!apiKey) {
    return { error: '请先在翻译插件中配置 API Key，或在本插件中配置' };
  }

  const pc = PROVIDER_CONFIGS[providerKey] || PROVIDER_CONFIGS.deepseek;
  const baseUrl = config[`${providerKey}_baseUrl`] || pc.baseUrl;
  const model = config[`${providerKey}_model`] || pc.defaultModel;

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      stream: false
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    return { error: `AI 分析失败 (${response.status}): ${errText}` };
  }

  const data = await response.json();
  const result = data.choices?.[0]?.message?.content || '分析结果为空';
  return { result };
}

// === Utils ===
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
```

- [ ] **Step 2: Commit**

```bash
git add product-insight-capture/background/background.js
git commit -m "feat: add background with context menu, CRUD, and AI analysis"
```

---

## Task 3: Content Script — Capture Popup Entry

**Files:**
- Modify: `product-insight-capture/content/content.js`

- [ ] **Step 1: Write content.js entry point**

```js
// content/content.js
import { CapturePopup } from './capture.js';

let popup = null;

function getSelection() {
  const sel = window.getSelection();
  const text = sel.toString().trim();
  let rect = null;
  if (text && sel.rangeCount > 0) {
    rect = sel.getRangeAt(0).getBoundingClientRect();
  }
  return { text, rect };
}

function openCapture(options = {}) {
  if (popup) popup.remove();
  popup = new CapturePopup();
  const { text, rect } = getSelection();
  const selectedText = options.selectedText || text;
  const sourceUrl = options.sourceUrl || (selectedText ? window.location.href : '');
  const sourceTitle = options.sourceTitle || (selectedText ? document.title : '');
  popup.show({ selectedText, sourceUrl, sourceTitle, rect });
}

// Listen for shortcut
chrome.commands?.onCommand?.addListener?.((command) => {
  if (command === 'capture-insight') openCapture();
});

// Listen for messages from background (shortcut or context menu)
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'openCapture') {
    openCapture({
      selectedText: message.selectedText,
      sourceUrl: message.sourceUrl,
      sourceTitle: message.sourceTitle
    });
  }
});

// Also handle Alt+N directly in content script as fallback
document.addEventListener('keydown', (e) => {
  if (e.altKey && e.key === 'n') {
    e.preventDefault();
    openCapture();
  }
});
```

Note: Since content scripts can't use ES module imports directly, this file will be merged with capture.js into a single content.js (same pattern as the translation plugin). The build step will handle this.

- [ ] **Step 2: Commit**

```bash
git add product-insight-capture/content/content.js
git commit -m "feat: add content script entry point with shortcut and message handling"
```

---

## Task 4: Capture Popup UI

**Files:**
- Create: `product-insight-capture/content/capture.css`
- Modify: `product-insight-capture/content/capture.js`

- [ ] **Step 1: Write capture.css**

```css
/* content/capture.css */
:host { all: initial; }

.popup {
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 2147483647;
  width: 400px;
  background: #fff;
  border-radius: 10px;
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.2);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 14px;
  color: #333;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: #f7f7f7;
  border-bottom: 1px solid #e0e0e0;
  font-weight: 600;
  font-size: 15px;
}

.close-btn {
  background: none;
  border: none;
  font-size: 18px;
  cursor: pointer;
  color: #888;
  padding: 0 4px;
  line-height: 1;
}

.close-btn:hover { color: #333; }

.body { padding: 12px 16px; }

.textarea {
  width: 100%;
  min-height: 80px;
  border: 1px solid #ddd;
  border-radius: 6px;
  padding: 8px 10px;
  font-size: 14px;
  font-family: inherit;
  resize: vertical;
  box-sizing: border-box;
  outline: none;
}

.textarea:focus { border-color: #4a90d9; }

.source-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  font-size: 12px;
  color: #888;
}

.source-url {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.source-remove {
  background: none;
  border: none;
  cursor: pointer;
  color: #aaa;
  font-size: 14px;
  padding: 0 2px;
}

.source-remove:hover { color: #d32f2f; }

.tags-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
}

.tag-chip {
  padding: 4px 10px;
  border-radius: 12px;
  border: 1px solid #ddd;
  background: #fff;
  font-size: 12px;
  cursor: pointer;
  color: #555;
  user-select: none;
}

.tag-chip:hover { background: #f0f0f0; }

.tag-chip.selected {
  background: #4a90d9;
  color: #fff;
  border-color: #4a90d9;
}

.footer {
  padding: 10px 16px 14px;
  display: flex;
  justify-content: flex-end;
}

.save-btn {
  padding: 8px 24px;
  background: #4a90d9;
  color: #fff;
  border: none;
  border-radius: 6px;
  font-size: 14px;
  cursor: pointer;
}

.save-btn:hover { background: #357abd; }

.toast {
  position: fixed;
  bottom: 30px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2147483647;
  background: #333;
  color: #fff;
  padding: 10px 24px;
  border-radius: 6px;
  font-size: 14px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  opacity: 0;
  transition: opacity 0.3s;
}

.toast.show { opacity: 1; }
```

- [ ] **Step 2: Write capture.js**

```js
// content/capture.js
const CSS_TEXT = `__CAPTURE_CSS__`;

export class CapturePopup {
  constructor() {
    this.host = document.createElement('div');
    this.host.className = 'insight-capture-root';
    this.shadow = this.host.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = CSS_TEXT;
    this.shadow.appendChild(style);

    this.container = document.createElement('div');
    this.container.className = 'popup';
    this.shadow.appendChild(this.container);

    this.selectedTags = [];
    this.sourceUrl = '';
    this.sourceTitle = '';

    this._buildDOM();
    this._bindEvents();

    document.body.appendChild(this.host);
  }

  _buildDOM() {
    this.container.innerHTML = `
      <div class="header">
        <span>记录洞察</span>
        <button class="close-btn">&times;</button>
      </div>
      <div class="body">
        <textarea class="textarea" placeholder="记录你的想法..."></textarea>
        <div class="source-row" style="display:none;">
          <span class="source-url"></span>
          <button class="source-remove">&times;</button>
        </div>
        <div class="tags-row"></div>
      </div>
      <div class="footer">
        <button class="save-btn">保存</button>
      </div>
    `;

    this.closeBtn = this.container.querySelector('.close-btn');
    this.textarea = this.container.querySelector('.textarea');
    this.sourceRow = this.container.querySelector('.source-row');
    this.sourceUrlEl = this.container.querySelector('.source-url');
    this.sourceRemoveBtn = this.container.querySelector('.source-remove');
    this.tagsRow = this.container.querySelector('.tags-row');
    this.saveBtn = this.container.querySelector('.save-btn');
  }

  async _loadTags() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'getTags' });
      const tags = response || [];
      this.tagsRow.innerHTML = '';
      tags.forEach(tag => {
        const chip = document.createElement('span');
        chip.className = 'tag-chip';
        chip.textContent = tag;
        chip.addEventListener('click', () => {
          if (this.selectedTags.includes(tag)) {
            this.selectedTags = this.selectedTags.filter(t => t !== tag);
            chip.classList.remove('selected');
          } else {
            this.selectedTags.push(tag);
            chip.classList.add('selected');
          }
        });
        this.tagsRow.appendChild(chip);
      });
    } catch (e) {
      // fallback tags
      const fallback = ['需求', 'Bug', '灵感', '竞品', '反馈', '待办'];
      fallback.forEach(tag => {
        const chip = document.createElement('span');
        chip.className = 'tag-chip';
        chip.textContent = tag;
        chip.addEventListener('click', () => {
          if (this.selectedTags.includes(tag)) {
            this.selectedTags = this.selectedTags.filter(t => t !== tag);
            chip.classList.remove('selected');
          } else {
            this.selectedTags.push(tag);
            chip.classList.add('selected');
          }
        });
        this.tagsRow.appendChild(chip);
      });
    }
  }

  _bindEvents() {
    this.closeBtn.addEventListener('click', () => this.remove());

    this.shadow.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.remove();
    });

    this.sourceRemoveBtn.addEventListener('click', () => {
      this.sourceUrl = '';
      this.sourceTitle = '';
      this.sourceRow.style.display = 'none';
    });

    this.saveBtn.addEventListener('click', () => this._save());
  }

  show({ selectedText, sourceUrl, sourceTitle, rect }) {
    this.textarea.value = selectedText || '';
    this.sourceUrl = sourceUrl || '';
    this.sourceTitle = sourceTitle || '';
    this.selectedTags = [];

    if (this.sourceUrl) {
      this.sourceUrlEl.textContent = this.sourceUrl;
      this.sourceRow.style.display = 'flex';
    } else {
      this.sourceRow.style.display = 'none';
    }

    this.host.style.display = 'block';
    this._loadTags();

    setTimeout(() => this.textarea.focus(), 50);
  }

  async _save() {
    const content = this.textarea.value.trim();
    if (!content) return;

    const record = {
      content,
      sourceUrl: this.sourceUrl,
      sourceTitle: this.sourceTitle,
      tags: [...this.selectedTags]
    };

    try {
      await chrome.runtime.sendMessage({ type: 'saveRecord', record });
      this.remove();
      showToast('已保存');
    } catch (e) {
      showToast('保存失败: ' + e.message);
    }
  }

  remove() {
    this.host.remove();
  }
}

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'insight-capture-toast';
  const shadow = toast.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = `
    .toast { position: fixed; bottom: 30px; left: 50%; transform: translateX(-50%);
      z-index: 2147483647; background: #333; color: #fff; padding: 10px 24px;
      border-radius: 6px; font-size: 14px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  `;
  const div = document.createElement('div');
  div.className = 'toast';
  div.textContent = message;
  shadow.appendChild(style);
  shadow.appendChild(div);
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2000);
}
```

- [ ] **Step 3: Commit**

```bash
git add product-insight-capture/content/
git commit -m "feat: add capture popup with tag selector and source URL"
```

---

## Task 5: Build Script (CSS Inline)

**Files:**
- Create: `product-insight-capture/build.js`

- [ ] **Step 1: Write build script**

```js
// build.js
// Run: node build.js
// Merges capture.js into content.js and inlines capture.css
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'content');

// Read files
const css = fs.readFileSync(path.join(dir, 'capture.css'), 'utf-8');
let captureJs = fs.readFileSync(path.join(dir, 'capture.js'), 'utf-8');
let contentJs = fs.readFileSync(path.join(dir, 'content.js'), 'utf-8');

// Inline CSS into capture.js
captureJs = captureJs.replace('__CAPTURE_CSS__', css);

// Remove export/import from capture.js, merge into content.js
captureJs = captureJs.replace('export class CapturePopup', 'class CapturePopup');
contentJs = contentJs.replace("import { CapturePopup } from './capture.js';", '');
contentJs = contentJs.replace("chrome.commands?.onCommand?.addListener?.((command) => {", '// handled by background\n// chrome.commands?.onCommand?.addListener?.((command) => {');

// Merge
const merged = captureJs + '\n\n' + contentJs;
fs.writeFileSync(path.join(dir, 'content.js'), merged);
console.log('Built content.js with inlined CSS');
```

- [ ] **Step 2: Run build**

```bash
cd product-insight-capture && node build.js
```

- [ ] **Step 3: Commit**

```bash
git add product-insight-capture/build.js product-insight-capture/content/content.js
git commit -m "feat: add build script and merged content.js"
```

---

## Task 6: Panel Page — HTML + CSS

**Files:**
- Create: `product-insight-capture/panel/panel.html`
- Create: `product-insight-capture/panel/panel.css`

- [ ] **Step 1: Write panel.html**

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>产品洞察</title>
  <link rel="stylesheet" href="panel.css">
</head>
<body>
  <div class="app">
    <header class="header">
      <h1>产品洞察</h1>
      <div class="header-actions">
        <button id="analyzeBtn" class="btn btn-primary">AI 分析</button>
        <button id="exportBtn" class="btn">导出MD</button>
      </div>
    </header>

    <div class="tabs" id="tabs"></div>

    <div class="main">
      <div class="list-panel">
        <div id="recordList" class="record-list"></div>
        <div class="list-footer">
          <button id="deleteCompletedBtn" class="btn btn-small">删除已完成</button>
          <button id="addTagBtn" class="btn btn-small">+ 新建标签</button>
        </div>
      </div>
      <div class="analysis-panel">
        <div id="analysisResult" class="analysis-result">
          <p class="analysis-placeholder">点击「AI 分析」查看分析结果</p>
        </div>
      </div>
    </div>
  </div>

  <script src="panel.js"></script>
</body>
</html>
```

- [ ] **Step 2: Write panel.css**

```css
* { margin: 0; padding: 0; box-sizing: border-box; }

body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: #f5f5f5;
  color: #333;
  font-size: 14px;
}

.app { max-width: 1100px; margin: 0 auto; padding: 24px; }

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.header h1 { font-size: 22px; }

.header-actions { display: flex; gap: 8px; }

.btn {
  padding: 8px 16px;
  border: 1px solid #ddd;
  border-radius: 6px;
  background: #fff;
  font-size: 13px;
  cursor: pointer;
  color: #333;
}

.btn:hover { background: #f0f0f0; }

.btn-primary {
  background: #4a90d9;
  color: #fff;
  border-color: #4a90d9;
}

.btn-primary:hover { background: #357abd; }

.btn-small {
  padding: 5px 10px;
  font-size: 12px;
}

.tabs {
  display: flex;
  gap: 4px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.tab {
  padding: 6px 14px;
  border-radius: 16px;
  border: 1px solid #ddd;
  background: #fff;
  font-size: 13px;
  cursor: pointer;
  color: #555;
}

.tab:hover { background: #f0f0f0; }

.tab.active {
  background: #4a90d9;
  color: #fff;
  border-color: #4a90d9;
}

.main {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  min-height: 500px;
}

.list-panel {
  background: #fff;
  border-radius: 8px;
  border: 1px solid #e0e0e0;
  display: flex;
  flex-direction: column;
}

.record-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px 0;
}

.record-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 16px;
  border-bottom: 1px solid #f0f0f0;
}

.record-item:last-child { border-bottom: none; }

.record-item.completed .record-content {
  text-decoration: line-through;
  color: #999;
}

.record-checkbox {
  margin-top: 2px;
  cursor: pointer;
  width: 16px;
  height: 16px;
  flex-shrink: 0;
}

.record-body { flex: 1; }

.record-content { font-size: 14px; line-height: 1.5; word-break: break-word; }

.record-meta {
  margin-top: 4px;
  font-size: 11px;
  color: #999;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.record-meta a {
  color: #4a90d9;
  text-decoration: none;
}

.record-meta a:hover { text-decoration: underline; }

.record-actions { display: flex; gap: 4px; flex-shrink: 0; }

.record-delete {
  background: none;
  border: none;
  cursor: pointer;
  color: #ccc;
  font-size: 14px;
  padding: 2px 4px;
}

.record-delete:hover { color: #d32f2f; }

.list-footer {
  padding: 8px 16px;
  border-top: 1px solid #f0f0f0;
  display: flex;
  gap: 8px;
}

.analysis-panel {
  background: #fff;
  border-radius: 8px;
  border: 1px solid #e0e0e0;
  padding: 16px;
  overflow-y: auto;
}

.analysis-placeholder {
  color: #999;
  text-align: center;
  margin-top: 40px;
}

.analysis-result h3 {
  font-size: 15px;
  margin: 16px 0 8px;
  color: #4a90d9;
}

.analysis-result h3:first-child { margin-top: 0; }

.analysis-result p,
.analysis-result li {
  font-size: 13px;
  line-height: 1.7;
  color: #444;
}

.analysis-result ul { padding-left: 20px; }

.analysis-loading {
  text-align: center;
  color: #999;
  margin-top: 40px;
}

.empty-state {
  text-align: center;
  color: #999;
  margin-top: 60px;
  font-size: 14px;
}
```

- [ ] **Step 3: Commit**

```bash
git add product-insight-capture/panel/panel.html product-insight-capture/panel/panel.css
git commit -m "feat: add panel HTML and CSS"
```

---

## Task 7: Panel Page — JS Logic

**Files:**
- Modify: `product-insight-capture/panel/panel.js`

- [ ] **Step 1: Write panel.js**

```js
// panel/panel.js
let allRecords = [];
let activeFilter = 'all'; // 'all' or tag name

// === Init ===
document.addEventListener('DOMContentLoaded', async () => {
  await loadRecords();
  await renderTabs();
  renderRecords();
  bindEvents();
});

function bindEvents() {
  document.getElementById('analyzeBtn').addEventListener('click', runAnalysis);
  document.getElementById('exportBtn').addEventListener('click', exportMarkdown);
  document.getElementById('deleteCompletedBtn').addEventListener('click', deleteCompleted);
  document.getElementById('addTagBtn').addEventListener('click', addCustomTag);
}

// === Data ===
async function loadRecords() {
  try {
    allRecords = await chrome.runtime.sendMessage({ type: 'getRecords' });
  } catch (e) {
    allRecords = [];
  }
}

// === Tabs ===
async function renderTabs() {
  const tabsEl = document.getElementById('tabs');
  let tags = [];
  try {
    tags = await chrome.runtime.sendMessage({ type: 'getTags' });
  } catch (e) {
    tags = ['需求', 'Bug', '灵感', '竞品', '反馈', '待办'];
  }

  tabsEl.innerHTML = '';

  // "All" tab
  const allTab = document.createElement('span');
  allTab.className = 'tab' + (activeFilter === 'all' ? ' active' : '');
  allTab.textContent = `全部(${allRecords.length})`;
  allTab.addEventListener('click', () => { activeFilter = 'all'; renderTabs(); renderRecords(); });
  tabsEl.appendChild(allTab);

  // Per-tag tabs
  tags.forEach(tag => {
    const count = allRecords.filter(r => !r.completed && (r.tags || []).includes(tag)).length;
    const tab = document.createElement('span');
    tab.className = 'tab' + (activeFilter === tag ? ' active' : '');
    tab.textContent = `${tag}(${count})`;
    tab.addEventListener('click', () => { activeFilter = tag; renderTabs(); renderRecords(); });
    tabsEl.appendChild(tab);
  });
}

// === Records ===
function renderRecords() {
  const listEl = document.getElementById('recordList');
  let records = allRecords;

  if (activeFilter !== 'all') {
    records = records.filter(r => (r.tags || []).includes(activeFilter));
  }

  // Sort: incomplete first, then by createdAt desc
  records.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return b.createdAt - a.createdAt;
  });

  if (records.length === 0) {
    listEl.innerHTML = '<div class="empty-state">暂无记录</div>';
    return;
  }

  listEl.innerHTML = '';
  records.forEach(record => {
    const item = document.createElement('div');
    item.className = 'record-item' + (record.completed ? ' completed' : '');

    const date = new Date(record.createdAt).toLocaleDateString('zh-CN');
    const tags = (record.tags || []).join(' · ');
    const sourceLink = record.sourceUrl
      ? `<a href="${escapeHtml(record.sourceUrl)}" target="_blank" title="${escapeHtml(record.sourceTitle || '')}">来源</a>`
      : '';

    item.innerHTML = `
      <input type="checkbox" class="record-checkbox" ${record.completed ? 'checked' : ''} />
      <div class="record-body">
        <div class="record-content">${escapeHtml(record.content)}</div>
        <div class="record-meta">
          ${tags ? `<span>${escapeHtml(tags)}</span>` : ''}
          <span>${date}</span>
          ${sourceLink}
        </div>
      </div>
      <div class="record-actions">
        <button class="record-delete" title="删除">&times;</button>
      </div>
    `;

    const checkbox = item.querySelector('.record-checkbox');
    checkbox.addEventListener('change', async () => {
      await chrome.runtime.sendMessage({
        type: 'updateRecord',
        id: record.id,
        updates: { completed: checkbox.checked }
      });
      record.completed = checkbox.checked;
      record.completedAt = checkbox.checked ? Date.now() : null;
      item.className = 'record-item' + (record.completed ? ' completed' : '');
      renderTabs();
    });

    const deleteBtn = item.querySelector('.record-delete');
    deleteBtn.addEventListener('click', async () => {
      await chrome.runtime.sendMessage({ type: 'deleteRecord', id: record.id });
      allRecords = allRecords.filter(r => r.id !== record.id);
      renderTabs();
      renderRecords();
    });

    listEl.appendChild(item);
  });
}

// === AI Analysis ===
async function runAnalysis() {
  const resultEl = document.getElementById('analysisResult');
  resultEl.innerHTML = '<div class="analysis-loading">AI 分析中，请稍候...</div>';

  try {
    const response = await chrome.runtime.sendMessage({ type: 'analyzeInsights' });
    if (response.error) {
      resultEl.innerHTML = `<div class="analysis-placeholder">${escapeHtml(response.error)}</div>`;
    } else {
      resultEl.innerHTML = formatAnalysis(response.result);
    }
  } catch (e) {
    resultEl.innerHTML = `<div class="analysis-placeholder">分析失败: ${escapeHtml(e.message)}</div>`;
  }
}

function formatAnalysis(text) {
  // Simple markdown-like formatting
  return text
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h3>$1</h3>')
    .replace(/^# (.+)$/gm, '<h3>$1</h3>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>\n?)+/g, '<ul>$&</ul>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n\n/g, '</p><p>')
    .replace(/^(.+)$/gm, (match) => {
      if (match.startsWith('<')) return match;
      return match;
    });
}

// === Export ===
function exportMarkdown() {
  const grouped = {};
  allRecords.forEach(r => {
    const tags = (r.tags || []).length > 0 ? r.tags : ['未分类'];
    tags.forEach(tag => {
      if (!grouped[tag]) grouped[tag] = [];
      grouped[tag].push(r);
    });
  });

  let md = `# 产品洞察清单 - ${new Date().toLocaleDateString('zh-CN')}\n\n`;

  // Incomplete first
  Object.entries(grouped).forEach(([tag, records]) => {
    const incomplete = records.filter(r => !r.completed);
    if (incomplete.length > 0) {
      md += `## ${tag} (${incomplete.length})\n`;
      incomplete.forEach(r => {
        const date = new Date(r.createdAt).toLocaleDateString('zh-CN');
        md += `- [ ] ${r.content}\n`;
        if (r.sourceUrl) md += `  - 来源：${r.sourceUrl}\n`;
        md += `  - 时间：${date}\n`;
      });
      md += '\n';
    }
  });

  // Completed
  const completed = allRecords.filter(r => r.completed);
  if (completed.length > 0) {
    md += `## 已完成 (${completed.length})\n`;
    completed.forEach(r => {
      md += `- [x] ${r.content}\n`;
    });
  }

  // Download
  const blob = new Blob([md], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `product-insights-${new Date().toISOString().slice(0, 10)}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

// === Actions ===
async function deleteCompleted() {
  await chrome.runtime.sendMessage({ type: 'deleteCompleted' });
  allRecords = allRecords.filter(r => !r.completed);
  renderTabs();
  renderRecords();
}

async function addCustomTag() {
  const tag = prompt('输入新标签名称：');
  if (!tag || !tag.trim()) return;
  try {
    await chrome.runtime.sendMessage({ type: 'addTag', tag: tag.trim() });
    await renderTabs();
  } catch (e) {
    alert('添加标签失败');
  }
}

// === Utils ===
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
```

- [ ] **Step 2: Commit**

```bash
git add product-insight-capture/panel/panel.js
git commit -m "feat: add panel logic with record list, tag filter, AI analysis, and export"
```

---

## Task 8: Popup (Open Panel Button)

**Files:**
- Modify: `product-insight-capture/popup/popup.html`
- Modify: `product-insight-capture/popup/popup.js`
- Modify: `product-insight-capture/popup/popup.css`

- [ ] **Step 1: Write popup.html**

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <link rel="stylesheet" href="popup.css">
</head>
<body>
  <div class="container">
    <h2>产品洞察收集器</h2>
    <button id="openPanelBtn" class="open-btn">打开管理面板</button>
    <p class="hint">快捷键 Alt+N 快速记录</p>
  </div>
  <script src="popup.js"></script>
</body>
</html>
```

- [ ] **Step 2: Write popup.css**

```css
body {
  width: 240px;
  margin: 0;
  padding: 16px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 14px;
  color: #333;
}

h2 { font-size: 16px; margin-bottom: 12px; }

.open-btn {
  width: 100%;
  padding: 10px;
  background: #4a90d9;
  color: #fff;
  border: none;
  border-radius: 6px;
  font-size: 14px;
  cursor: pointer;
}

.open-btn:hover { background: #357abd; }

.hint {
  margin-top: 10px;
  font-size: 12px;
  color: #999;
  text-align: center;
}
```

- [ ] **Step 3: Write popup.js**

```js
document.getElementById('openPanelBtn').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('panel/panel.html') });
  window.close();
});
```

- [ ] **Step 4: Commit**

```bash
git add product-insight-capture/popup/
git commit -m "feat: add popup with open panel button"
```

---

## Task 9: Integration Testing

- [ ] **Step 1: Load and test basic capture**

1. Load extension in Chrome
2. Navigate to any webpage
3. Press Alt+N → capture popup appears
4. Type some text, select a tag, click Save
5. Verify toast "已保存" appears

- [ ] **Step 2: Test right-click capture**

1. Select text on a webpage
2. Right-click → "记录到洞察"
3. Verify popup opens with selected text pre-filled and source URL shown

- [ ] **Step 3: Test panel**

1. Click extension icon → click "打开管理面板"
2. Verify records appear in the list
3. Click tag tabs to filter
4. Click checkbox to mark complete
5. Click delete to remove a record

- [ ] **Step 4: Test AI analysis**

1. Add at least 3 records with different tags
2. Click "AI 分析"
3. Verify analysis result appears (requires API Key configured in translation plugin)

- [ ] **Step 5: Test export**

1. Click "导出MD"
2. Verify .md file downloads with correct content

- [ ] **Step 6: Test edge cases**

- Capture popup with no text selected → empty textarea
- Capture with very long selected text
- Delete all records → empty state shows
- Add custom tag → appears in tabs and capture popup

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "fix: polish after integration testing"
```

---

## Spec Coverage Check

| Spec Requirement | Task |
|-----------------|------|
| MV3 manifest + project structure | Task 1 |
| Context menu "记录到洞察" | Task 2 |
| Alt+N shortcut | Task 1 (manifest) + Task 3 (content) |
| Capture popup with text, tags, source | Task 4 |
| Shadow DOM isolation | Task 4 |
| Save records to chrome.storage | Task 2 |
| Record data structure (id, content, sourceUrl, tags, etc.) | Task 2 |
| Panel with tag filter tabs | Task 6 + Task 7 |
| Mark complete / delete | Task 7 |
| Delete completed bulk | Task 7 |
| AI analysis with 4 dimensions | Task 2 (background) |
| Reuse translation plugin API Key config | Task 2 |
| Provider logic (5 vendors) | Task 2 |
| Export to Markdown | Task 7 |
| Custom tag management | Task 2 + Task 7 |
| Toast on save | Task 4 |
| Popup with "Open Panel" button | Task 8 |
| Build script for CSS inline | Task 5 |
| Integration testing | Task 9 |
