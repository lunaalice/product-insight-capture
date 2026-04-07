# AI 划词翻译浏览器插件 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Chromium browser extension that translates selected text on any webpage using domestic Chinese LLM APIs (DeepSeek, Qwen, Kimi, Ernie, Mimo), with a floating tooltip UI, multi-turn chat, and configurable prompts.

**Architecture:** Pure frontend Manifest V3 extension. Content script detects text selection and renders a Shadow DOM tooltip. Background service worker handles all API calls (bypassing CORS). A provider abstraction layer normalizes differences between LLM APIs. Chrome storage persists user config.

**Tech Stack:** Vanilla JS (ES Modules), Manifest V3, Chrome Extensions API, fetch + SSE, Shadow DOM, chrome.storage.local.

---

## File Map

| File | Responsibility |
|------|---------------|
| `manifest.json` | MV3 manifest: permissions, content scripts, background, popup |
| `background/background.js` | Service worker: message routing, API calls via providers |
| `providers/base.js` | Abstract base class for LLM providers |
| `providers/openai-compat.js` | Shared logic for OpenAI-compatible APIs (DeepSeek, Qwen, Kimi, Mimo) |
| `providers/ernie.js` | Baidu Ernie API adapter |
| `providers/index.js` | Provider registry and factory |
| `prompts/presets.js` | Predefined translation prompts (general, academic, casual, technical) |
| `content/content.js` | Entry point: glue selection detection and tooltip |
| `content/selection.js` | Text selection detection and debouncing |
| `content/tooltip.js` | Shadow DOM tooltip: rendering, positioning, drag, multi-turn chat |
| `content/tooltip.css` | Tooltip styles (loaded into Shadow DOM) |
| `popup/popup.html` | Settings panel HTML |
| `popup/popup.js` | Settings logic: save/load config from chrome.storage |
| `popup/popup.css` | Settings panel styles |
| `icons/icon16.png` | Extension icon 16x16 |
| `icons/icon48.png` | Extension icon 48x48 |
| `icons/icon128.png` | Extension icon 128x128 |

---

## Task 1: Project Skeleton + Manifest

**Files:**
- Create: `ai-translator-extension/manifest.json`
- Create: `ai-translator-extension/icons/icon16.png` (placeholder)
- Create: `ai-translator-extension/icons/icon48.png` (placeholder)
- Create: `ai-translator-extension/icons/icon128.png` (placeholder)

- [ ] **Step 1: Create manifest.json**

```json
{
  "manifest_version": 3,
  "name": "AI 划词翻译",
  "version": "0.1.0",
  "description": "选中文本后调用大模型进行翻译",
  "permissions": ["storage", "activeTab"],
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
  }
}
```

- [ ] **Step 2: Create placeholder icons**

Create simple SVG-based PNG placeholders. For now, create minimal solid-color icons:

```bash
mkdir -p ai-translator-extension/icons
# Use a simple colored square as placeholder — real icons can be designed later
```

Create `ai-translator-extension/icons/icon16.png`, `icon48.png`, `icon128.png` as simple placeholder images (solid blue squares).

- [ ] **Step 3: Create directory structure and stub files**

```bash
mkdir -p ai-translator-extension/{background,content,providers,prompts,popup,icons}
```

Create empty stub files for each module (will be populated in later tasks):
- `background/background.js` — `// placeholder`
- `content/content.js` — `// placeholder`
- `content/selection.js` — `// placeholder`
- `content/tooltip.js` — `// placeholder`
- `content/tooltip.css` — empty
- `providers/base.js` — `// placeholder`
- `providers/openai-compat.js` — `// placeholder`
- `providers/ernie.js` — `// placeholder`
- `providers/index.js` — `// placeholder`
- `prompts/presets.js` — `// placeholder`
- `popup/popup.html` — `// placeholder`
- `popup/popup.js` — `// placeholder`
- `popup/popup.css` — empty

- [ ] **Step 4: Verify extension loads in Chrome**

1. Open `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked" → select `ai-translator-extension/` directory
4. Verify: extension appears in list without errors

- [ ] **Step 5: Commit**

```bash
git add ai-translator-extension/
git commit -m "feat: scaffold project structure and manifest"
```

---

## Task 2: Prompt Presets

**Files:**
- Create: `ai-translator-extension/prompts/presets.js`

- [ ] **Step 1: Write prompt presets module**

```js
// prompts/presets.js
export const PRESETS = {
  general: {
    name: '通用',
    systemPrompt: '你是一个翻译助手。请将用户输入的文本翻译成目标语言。只输出翻译结果，不要添加任何解释。'
  },
  academic: {
    name: '学术',
    systemPrompt: '你是一个学术翻译助手。请将用户输入的文本翻译成目标语言，保留专业术语的准确性，使用正式的学术表达。只输出翻译结果。'
  },
  casual: {
    name: '口语化',
    systemPrompt: '你是一个翻译助手。请将用户输入的文本翻译成目标语言，使用自然流畅的口语化表达。只输出翻译结果。'
  },
  technical: {
    name: '技术文档',
    systemPrompt: '你是一个技术文档翻译助手。请将用户输入的文本翻译成目标语言，保留代码、变量名、技术术语不翻译，使用简洁准确的技术表达。只输出翻译结果。'
  }
};

export function getSystemPrompt(presetKey, customPrompt) {
  if (customPrompt && customPrompt.trim()) {
    return customPrompt.trim();
  }
  const preset = PRESETS[presetKey];
  return preset ? preset.systemPrompt : PRESETS.general.systemPrompt;
}
```

- [ ] **Step 2: Commit**

```bash
git add ai-translator-extension/prompts/presets.js
git commit -m "feat: add translation prompt presets"
```

---

## Task 3: Provider Base Class + OpenAI-Compatible Provider

**Files:**
- Create: `ai-translator-extension/providers/base.js`
- Create: `ai-translator-extension/providers/openai-compat.js`

- [ ] **Step 1: Write base provider class**

```js
// providers/base.js
export class BaseProvider {
  constructor(config) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl;
    this.model = config.model;
  }

  /**
   * Translate text with streaming support.
   * @param {string} text - Source text
   * @param {object} options - { from, to, systemPrompt }
   * @param {function} onChunk - Called with each text chunk for streaming
   * @returns {Promise<string>} - Full translated text
   */
  async translate(text, options, onChunk) {
    throw new Error('translate() not implemented');
  }

  /**
   * Multi-turn chat with translation context.
   * @param {Array} messages - [{ role, content }]
   * @param {function} onChunk - Called with each text chunk for streaming
   * @returns {Promise<string>} - Full response text
   */
  async chat(messages, onChunk) {
    throw new Error('chat() not implemented');
  }
}
```

- [ ] **Step 2: Write OpenAI-compatible provider**

```js
// providers/openai-compat.js
import { BaseProvider } from './base.js';

export class OpenAICompatProvider extends BaseProvider {
  async translate(text, options, onChunk) {
    const { from, to, systemPrompt } = options;
    const targetLang = to || '中文';
    const sourceLangHint = from ? `源语言：${from}。` : '自动检测源语言。';

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: `${sourceLangHint}目标语言：${targetLang}。\n\n${text}` }
    ];

    return this._request(messages, onChunk);
  }

  async chat(messages, onChunk) {
    return this._request(messages, onChunk);
  }

  async _request(messages, onChunk) {
    const url = `${this.baseUrl}/chat/completions`;
    const body = {
      model: this.model,
      messages: messages,
      stream: true
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`
      },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`API 请求失败 (${response.status}): ${errorText}`);
    }

    return this._parseSSE(response, onChunk);
  }

  async _parseSSE(response, onChunk) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullText = '';
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data: ')) continue;
        const data = trimmed.slice(6);
        if (data === '[DONE]') continue;

        try {
          const parsed = JSON.parse(data);
          const content = parsed.choices?.[0]?.delta?.content;
          if (content) {
            fullText += content;
            if (onChunk) onChunk(content);
          }
        } catch (e) {
          // skip malformed chunks
        }
      }
    }

    return fullText;
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add ai-translator-extension/providers/
git commit -m "feat: add base provider and OpenAI-compatible provider with SSE streaming"
```

---

## Task 4: Ernie Provider + Provider Registry

**Files:**
- Create: `ai-translator-extension/providers/ernie.js`
- Create: `ai-translator-extension/providers/index.js`

- [ ] **Step 1: Write Ernie provider**

Baidu Ernie uses a different API format. It requires an access token and has a different request/response structure.

```js
// providers/ernie.js
import { BaseProvider } from './base.js';

export class ErnieProvider extends BaseProvider {
  constructor(config) {
    super(config);
    // Ernie uses apiKey format: "API_KEY:SECRET_KEY"
    const [apiKey, secretKey] = (config.apiKey || '').split(':');
    this.apiKey = apiKey;
    this.secretKey = secretKey;
    this.accessToken = null;
  }

  async _getAccessToken() {
    if (this.accessToken) return this.accessToken;

    const url = `https://aip.baidubce.com/oauth/2.0/token?grant_type=client_credentials&client_id=${this.apiKey}&client_secret=${this.secretKey}`;
    const res = await fetch(url, { method: 'POST' });
    const data = await res.json();

    if (data.error) {
      throw new Error(`Ernie 获取 token 失败: ${data.error_description}`);
    }

    this.accessToken = data.access_token;
    // Token typically expires in ~30 days, we'll refresh on error
    return this.accessToken;
  }

  async translate(text, options, onChunk) {
    const { from, to, systemPrompt } = options;
    const targetLang = to || '中文';
    const sourceLangHint = from ? `源语言：${from}。` : '自动检测源语言。';

    const messages = [
      { role: 'user', content: `${systemPrompt}\n\n${sourceLangHint}目标语言：${targetLang}。\n\n${text}` }
    ];

    return this._request(messages, onChunk);
  }

  async chat(messages, onChunk) {
    return this._request(messages, onChunk);
  }

  async _request(messages, onChunk) {
    const token = await this._getAccessToken();
    const url = `${this.baseUrl || 'https://aip.baidubce.com'}/rpc/2.0/ai_custom/v1/wenxinworkshop/chat/${this.model || 'ernie-bot'}?access_token=${token}`;

    const body = {
      messages: messages,
      stream: true
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      // If 401, clear token and retry once
      if (response.status === 401) {
        this.accessToken = null;
        return this._request(messages, onChunk);
      }
      const errorText = await response.text();
      throw new Error(`Ernie API 请求失败 (${response.status}): ${errorText}`);
    }

    return this._parseSSE(response, onChunk);
  }

  async _parseSSE(response, onChunk) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullText = '';
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data: ')) continue;
        const data = trimmed.slice(6);

        try {
          const parsed = JSON.parse(data);
          const content = parsed.result;
          if (content) {
            fullText += content;
            if (onChunk) onChunk(content);
          }
        } catch (e) {
          // skip
        }
      }
    }

    return fullText;
  }
}
```

- [ ] **Step 2: Write provider registry**

```js
// providers/index.js
import { OpenAICompatProvider } from './openai-compat.js';
import { ErnieProvider } from './ernie.js';

const PROVIDER_CONFIGS = {
  deepseek: {
    name: 'DeepSeek',
    class: OpenAICompatProvider,
    baseUrl: 'https://api.deepseek.com',
    defaultModel: 'deepseek-chat'
  },
  qwen: {
    name: '通义千问',
    class: OpenAICompatProvider,
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-turbo'
  },
  kimi: {
    name: 'Kimi',
    class: OpenAICompatProvider,
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k'
  },
  mimo: {
    name: 'Mimo',
    class: OpenAICompatProvider,
    baseUrl: 'https://api.mimo.com/v1',
    defaultModel: 'mimo'
  },
  ernie: {
    name: '文心一言',
    class: ErnieProvider,
    baseUrl: 'https://aip.baidubce.com',
    defaultModel: 'ernie-bot'
  }
};

export function createProvider(providerKey, config) {
  const providerConfig = PROVIDER_CONFIGS[providerKey];
  if (!providerConfig) {
    throw new Error(`未知的 provider: ${providerKey}`);
  }

  const ProviderClass = providerConfig.class;
  return new ProviderClass({
    apiKey: config.apiKey,
    baseUrl: config.baseUrl || providerConfig.baseUrl,
    model: config.model || providerConfig.defaultModel
  });
}

export function getProviderList() {
  return Object.entries(PROVIDER_CONFIGS).map(([key, config]) => ({
    key,
    name: config.name,
    defaultModel: config.defaultModel,
    baseUrl: config.baseUrl
  }));
}
```

- [ ] **Step 3: Commit**

```bash
git add ai-translator-extension/providers/
git commit -m "feat: add Ernie provider and provider registry"
```

---

## Task 5: Background Service Worker

**Files:**
- Modify: `ai-translator-extension/background/background.js`

- [ ] **Step 1: Write background service worker**

```js
// background/background.js
import { createProvider } from '../providers/index.js';
import { getSystemPrompt } from '../prompts/presets.js';

// Store conversation history per tab (keyed by tabId)
const conversationHistory = {};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'translate') {
    handleTranslate(message, sender.tab?.id)
      .then(sendResponse)
      .catch(err => sendResponse({ error: err.message }));
    return true; // keep channel open for async
  }

  if (message.type === 'chat') {
    handleChat(message, sender.tab?.id)
      .then(sendResponse)
      .catch(err => sendResponse({ error: err.message }));
    return true;
  }

  if (message.type === 'clearConversation') {
    delete conversationHistory[message.tabId || sender.tab?.id];
    sendResponse({ ok: true });
  }
});

async function handleTranslate(message, tabId) {
  const { text, from, to, provider: providerKey } = message;

  const config = await chrome.storage.local.get([
    `${providerKey}_apiKey`,
    `${providerKey}_model`,
    `${providerKey}_baseUrl`,
    'presetKey',
    'customPrompt'
  ]);

  const apiKey = config[`${providerKey}_apiKey`];
  if (!apiKey) {
    return { error: `请先在设置中配置 ${providerKey} 的 API Key` };
  }

  const systemPrompt = getSystemPrompt(config.presetKey, config.customPrompt);

  const provider = createProvider(providerKey, {
    apiKey,
    model: config[`${providerKey}_model`],
    baseUrl: config[`${providerKey}_baseUrl`]
  });

  // Build messages array with conversation history if exists
  let messages = [];
  if (tabId && conversationHistory[tabId]) {
    messages = [...conversationHistory[tabId]];
  }

  const sourceLangHint = from ? `源语言：${from}。` : '自动检测源语言。';
  const targetLang = to || '中文';
  const userContent = `${sourceLangHint}目标语言：${targetLang}。\n\n${text}`;

  if (messages.length === 0) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  messages.push({ role: 'user', content: userContent });

  // Stream via chunks sent back via port
  let fullText = '';
  try {
    fullText = await provider.translate(text, { from, to, systemPrompt }, (chunk) => {
      // We can't stream back through sendResponse, so we'll use a port
    });
  } catch (err) {
    return { error: err.message };
  }

  // Save to conversation history
  if (tabId) {
    if (!conversationHistory[tabId]) {
      conversationHistory[tabId] = [{ role: 'system', content: systemPrompt }];
    }
    conversationHistory[tabId].push({ role: 'user', content: userContent });
    conversationHistory[tabId].push({ role: 'assistant', content: fullText });

    // Keep history manageable (last 20 messages + system)
    if (conversationHistory[tabId].length > 21) {
      conversationHistory[tabId] = [
        conversationHistory[tabId][0],
        ...conversationHistory[tabId].slice(-20)
      ];
    }
  }

  return { text: fullText };
}

async function handleChat(message, tabId) {
  const { text, provider: providerKey } = message;

  const config = await chrome.storage.local.get([
    `${providerKey}_apiKey`,
    `${providerKey}_model`,
    `${providerKey}_baseUrl`
  ]);

  const apiKey = config[`${providerKey}_apiKey`];
  if (!apiKey) {
    return { error: `请先在设置中配置 ${providerKey} 的 API Key` };
  }

  const provider = createProvider(providerKey, {
    apiKey,
    model: config[`${providerKey}_model`],
    baseUrl: config[`${providerKey}_baseUrl`]
  });

  if (!tabId || !conversationHistory[tabId]) {
    return { error: '没有翻译上下文，请先进行一次翻译' };
  }

  conversationHistory[tabId].push({ role: 'user', content: text });

  let fullText = '';
  try {
    fullText = await provider.chat(conversationHistory[tabId], (chunk) => {
      // streaming handled via port in future iteration
    });
  } catch (err) {
    return { error: err.message };
  }

  conversationHistory[tabId].push({ role: 'assistant', content: fullText });

  return { text: fullText };
}
```

- [ ] **Step 2: Commit**

```bash
git add ai-translator-extension/background/background.js
git commit -m "feat: add background service worker with translate and chat handlers"
```

---

## Task 6: Content Script — Selection Detection

**Files:**
- Modify: `ai-translator-extension/content/selection.js`
- Modify: `ai-translator-extension/content/content.js`

- [ ] **Step 1: Write selection detection module**

```js
// content/selection.js
export class SelectionWatcher {
  constructor(onSelect) {
    this.onSelect = onSelect;
    this.debounceTimer = null;
    this.lastText = '';

    document.addEventListener('mouseup', this._handleMouseUp.bind(this));
  }

  _handleMouseUp(e) {
    // Ignore clicks inside the tooltip itself
    if (e.target.closest && e.target.closest('.ai-translator-root')) {
      return;
    }

    clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      const selection = window.getSelection();
      const text = selection.toString().trim();

      if (text && text !== this.lastText && text.length > 0 && text.length < 5000) {
        this.lastText = text;
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        this.onSelect({ text, rect });
      }
    }, 300);
  }

  reset() {
    this.lastText = '';
  }
}
```

- [ ] **Step 2: Write content script entry point**

```js
// content/content.js
import { SelectionWatcher } from './selection.js';
import { Tooltip } from './tooltip.js';

const tooltip = new Tooltip();
const watcher = new SelectionWatcher(({ text, rect }) => {
  tooltip.showAt(rect, text);
});

// Listen for shortcut trigger from background
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'shortcutTranslate') {
    const selection = window.getSelection();
    const text = selection.toString().trim();
    if (text) {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      tooltip.showAt(rect, text);
    }
  }
});
```

- [ ] **Step 3: Commit**

```bash
git add ai-translator-extension/content/selection.js ai-translator-extension/content/content.js
git commit -m "feat: add selection detection and content script entry point"
```

---

## Task 7: Tooltip UI — Core Rendering

**Files:**
- Modify: `ai-translator-extension/content/tooltip.js`
- Modify: `ai-translator-extension/content/tooltip.css`

- [ ] **Step 1: Write tooltip CSS**

```css
/* content/tooltip.css */
:host {
  all: initial;
}

.container {
  position: fixed;
  z-index: 2147483647;
  width: 380px;
  max-height: 400px;
  background: #fff;
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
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
  padding: 8px 12px;
  background: #f7f7f7;
  border-bottom: 1px solid #e0e0e0;
  cursor: move;
  user-select: none;
}

.header-label {
  font-size: 12px;
  color: #888;
}

.close-btn {
  background: none;
  border: none;
  font-size: 16px;
  cursor: pointer;
  color: #888;
  padding: 0 4px;
  line-height: 1;
}

.close-btn:hover {
  color: #333;
}

.source-text {
  padding: 8px 12px;
  font-size: 12px;
  color: #666;
  border-bottom: 1px solid #f0f0f0;
  max-height: 60px;
  overflow-y: auto;
  word-break: break-word;
}

.result-area {
  padding: 10px 12px;
  flex: 1;
  overflow-y: auto;
  line-height: 1.6;
  word-break: break-word;
  min-height: 40px;
}

.result-area.loading {
  color: #999;
  font-style: italic;
}

.result-area.error {
  color: #d32f2f;
}

.actions {
  display: flex;
  gap: 8px;
  padding: 6px 12px;
  border-top: 1px solid #f0f0f0;
}

.action-btn {
  background: #f0f0f0;
  border: 1px solid #ddd;
  border-radius: 4px;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
  color: #555;
}

.action-btn:hover {
  background: #e0e0e0;
}

.chat-input-area {
  display: flex;
  gap: 6px;
  padding: 8px 12px;
  border-top: 1px solid #f0f0f0;
}

.chat-input {
  flex: 1;
  border: 1px solid #ddd;
  border-radius: 4px;
  padding: 6px 8px;
  font-size: 13px;
  outline: none;
}

.chat-input:focus {
  border-color: #4a90d9;
}

.chat-send-btn {
  background: #4a90d9;
  color: #fff;
  border: none;
  border-radius: 4px;
  padding: 6px 12px;
  font-size: 12px;
  cursor: pointer;
}

.chat-send-btn:hover {
  background: #357abd;
}

.chat-send-btn:disabled {
  background: #ccc;
  cursor: not-allowed;
}
```

- [ ] **Step 2: Write tooltip JS class (core rendering)**

```js
// content/tooltip.js
const CSS_TEXT = `__TOOLTIP_CSS__`;

export class Tooltip {
  constructor() {
    this.host = document.createElement('div');
    this.host.className = 'ai-translator-root';
    this.shadow = this.host.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = CSS_TEXT;
    this.shadow.appendChild(style);

    this.container = document.createElement('div');
    this.container.className = 'container';
    this.shadow.appendChild(this.container);

    this.currentProvider = null;
    this.sourceText = '';
    this.isDragging = false;
    this.dragOffset = { x: 0, y: 0 };

    this._buildDOM();
    this._bindEvents();

    document.body.appendChild(this.host);
  }

  _buildDOM() {
    this.container.innerHTML = `
      <div class="header">
        <span class="header-label">AI 翻译</span>
        <button class="close-btn">&times;</button>
      </div>
      <div class="source-text"></div>
      <div class="result-area loading">翻译中...</div>
      <div class="actions">
        <button class="action-btn copy-btn">复制</button>
      </div>
      <div class="chat-input-area">
        <input class="chat-input" placeholder="追问翻译结果..." />
        <button class="chat-send-btn">发送</button>
      </div>
    `;

    this.headerEl = this.container.querySelector('.header');
    this.closeBtn = this.container.querySelector('.close-btn');
    this.sourceTextEl = this.container.querySelector('.source-text');
    this.resultEl = this.container.querySelector('.result-area');
    this.copyBtn = this.container.querySelector('.copy-btn');
    this.chatInput = this.container.querySelector('.chat-input');
    this.chatSendBtn = this.container.querySelector('.chat-send-btn');
  }

  _bindEvents() {
    this.closeBtn.addEventListener('click', () => this.hide());

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.hide();
    });

    document.addEventListener('mousedown', (e) => {
      if (!this.host.contains(e.target)) {
        this.hide();
      }
    });

    this.copyBtn.addEventListener('click', () => {
      navigator.clipboard.writeText(this.resultEl.textContent);
      this.copyBtn.textContent = '已复制';
      setTimeout(() => { this.copyBtn.textContent = '复制'; }, 1500);
    });

    this.chatSendBtn.addEventListener('click', () => this._sendChat());
    this.chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this._sendChat();
    });

    // Drag
    this.headerEl.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      const rect = this.container.getBoundingClientRect();
      this.dragOffset = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.isDragging) return;
      this.container.style.left = (e.clientX - this.dragOffset.x) + 'px';
      this.container.style.top = (e.clientY - this.dragOffset.y) + 'px';
      this.container.style.position = 'fixed';
      this.container.style.right = 'auto';
      this.container.style.bottom = 'auto';
    });

    document.addEventListener('mouseup', () => {
      this.isDragging = false;
    });
  }

  showAt(rect, text) {
    this.sourceText = text;
    this.sourceTextEl.textContent = text;
    this.resultEl.textContent = '翻译中...';
    this.resultEl.className = 'result-area loading';
    this.chatInput.value = '';
    this.currentProvider = null;

    // Position below selection
    const top = rect.bottom + window.scrollY + 8;
    const left = rect.left + window.scrollX;

    this.container.style.position = 'absolute';
    this.container.style.top = top + 'px';
    this.container.style.left = Math.min(left, window.innerWidth - 400) + 'px';
    this.container.style.right = 'auto';
    this.container.style.bottom = 'auto';

    this.host.style.display = 'block';

    // Trigger translation
    this._translate(text);
  }

  hide() {
    this.host.style.display = 'none';
    // Clear conversation in background
    if (this.currentProvider) {
      chrome.runtime.sendMessage({ type: 'clearConversation' });
    }
  }

  async _translate(text) {
    try {
      const config = await chrome.storage.local.get(['activeProvider']);
      const provider = config.activeProvider || 'deepseek';

      const response = await chrome.runtime.sendMessage({
        type: 'translate',
        text,
        provider
      });

      if (response.error) {
        this.resultEl.textContent = response.error;
        this.resultEl.className = 'result-area error';
      } else {
        this.resultEl.textContent = response.text;
        this.resultEl.className = 'result-area';
        this.currentProvider = provider;
      }
    } catch (err) {
      this.resultEl.textContent = '翻译请求失败: ' + err.message;
      this.resultEl.className = 'result-area error';
    }
  }

  async _sendChat() {
    const text = this.chatInput.value.trim();
    if (!text) return;

    this.chatInput.value = '';
    this.chatSendBtn.disabled = true;
    this.resultEl.textContent = '思考中...';
    this.resultEl.className = 'result-area loading';

    try {
      const config = await chrome.storage.local.get(['activeProvider']);
      const provider = config.activeProvider || 'deepseek';

      const response = await chrome.runtime.sendMessage({
        type: 'chat',
        text,
        provider
      });

      if (response.error) {
        this.resultEl.textContent = response.error;
        this.resultEl.className = 'result-area error';
      } else {
        this.resultEl.textContent = response.text;
        this.resultEl.className = 'result-area';
      }
    } catch (err) {
      this.resultEl.textContent = '请求失败: ' + err.message;
      this.resultEl.className = 'result-area error';
    } finally {
      this.chatSendBtn.disabled = false;
      this.chatInput.focus();
    }
  }
}
```

- [ ] **Step 3: Inline CSS into tooltip.js**

Since ES Modules can't import CSS directly in extensions without a bundler, inline the CSS text:

Replace `__TOOLTIP_CSS__` in `tooltip.js` with the actual CSS content from `tooltip.css`. Or, read the CSS file and embed it as a string literal.

Update `tooltip.js` line 2:
```js
const CSS_TEXT = `
:host { all: initial; }
.container { position: fixed; z-index: 2147483647; width: 380px; ... }
/* ... full CSS ... */
`;
```

Keep `tooltip.css` as the source of truth for edits, and inline it into JS.

- [ ] **Step 4: Test in Chrome**

1. Load extension in `chrome://extensions/`
2. Navigate to any webpage
3. Select some text (e.g., "Hello world")
4. Verify: tooltip appears below the selection
5. Verify: shows "翻译中..." then translation result
6. Verify: close button works
7. Verify: Esc key closes tooltip
8. Verify: click outside closes tooltip

- [ ] **Step 5: Commit**

```bash
git add ai-translator-extension/content/tooltip.js ai-translator-extension/content/tooltip.css
git commit -m "feat: add tooltip UI with Shadow DOM, drag, copy, and chat input"
```

---

## Task 8: Popup Settings Panel

**Files:**
- Modify: `ai-translator-extension/popup/popup.html`
- Modify: `ai-translator-extension/popup/popup.js`
- Modify: `ai-translator-extension/popup/popup.css`

- [ ] **Step 1: Write popup HTML**

```html
<!-- popup/popup.html -->
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <link rel="stylesheet" href="popup.css">
</head>
<body>
  <div class="container">
    <h2>AI 划词翻译设置</h2>

    <div class="section">
      <label>翻译厂商</label>
      <select id="provider">
        <option value="deepseek">DeepSeek</option>
        <option value="qwen">通义千问</option>
        <option value="kimi">Kimi</option>
        <option value="mimo">Mimo</option>
        <option value="ernie">文心一言</option>
      </select>
    </div>

    <div class="section">
      <label>API Key</label>
      <input type="password" id="apiKey" placeholder="输入 API Key" />
    </div>

    <div class="section">
      <label>模型（可选，留空使用默认）</label>
      <input type="text" id="model" placeholder="如 deepseek-chat" />
    </div>

    <div class="section">
      <label>Base URL（可选，留空使用默认）</label>
      <input type="text" id="baseUrl" placeholder="如 https://api.deepseek.com" />
    </div>

    <div class="section">
      <label>翻译风格</label>
      <select id="preset">
        <option value="general">通用</option>
        <option value="academic">学术</option>
        <option value="casual">口语化</option>
        <option value="technical">技术文档</option>
      </select>
    </div>

    <div class="section">
      <label>自定义 Prompt（可选，覆盖预设）</label>
      <textarea id="customPrompt" rows="3" placeholder="自定义翻译 prompt..."></textarea>
    </div>

    <button id="save" class="save-btn">保存</button>
    <div id="status" class="status"></div>
  </div>

  <script type="module" src="popup.js"></script>
</body>
</html>
```

- [ ] **Step 2: Write popup CSS**

```css
/* popup/popup.css */
body {
  width: 340px;
  margin: 0;
  padding: 16px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 14px;
  color: #333;
}

h2 {
  margin: 0 0 16px;
  font-size: 16px;
}

.section {
  margin-bottom: 12px;
}

.section label {
  display: block;
  margin-bottom: 4px;
  font-size: 12px;
  color: #666;
}

.section select,
.section input,
.section textarea {
  width: 100%;
  padding: 6px 8px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 13px;
  box-sizing: border-box;
}

.section textarea {
  resize: vertical;
}

.save-btn {
  width: 100%;
  padding: 8px;
  background: #4a90d9;
  color: #fff;
  border: none;
  border-radius: 4px;
  font-size: 14px;
  cursor: pointer;
  margin-top: 4px;
}

.save-btn:hover {
  background: #357abd;
}

.status {
  margin-top: 8px;
  text-align: center;
  font-size: 12px;
  color: #4caf50;
  min-height: 18px;
}
```

- [ ] **Step 3: Write popup JS**

```js
// popup/popup.js
const providerSelect = document.getElementById('provider');
const apiKeyInput = document.getElementById('apiKey');
const modelInput = document.getElementById('model');
const baseUrlInput = document.getElementById('baseUrl');
const presetSelect = document.getElementById('preset');
const customPromptInput = document.getElementById('customPrompt');
const saveBtn = document.getElementById('save');
const statusEl = document.getElementById('status');

// Load saved config
async function loadConfig() {
  const data = await chrome.storage.local.get([
    'activeProvider',
    'presetKey',
    'customPrompt'
  ]);

  const provider = data.activeProvider || 'deepseek';
  providerSelect.value = provider;

  const keys = await chrome.storage.local.get([
    `${provider}_apiKey`,
    `${provider}_model`,
    `${provider}_baseUrl`
  ]);

  apiKeyInput.value = keys[`${provider}_apiKey`] || '';
  modelInput.value = keys[`${provider}_model`] || '';
  baseUrlInput.value = keys[`${provider}_baseUrl`] || '';
  presetSelect.value = data.presetKey || 'general';
  customPromptInput.value = data.customPrompt || '';
}

// When provider changes, load that provider's config
providerSelect.addEventListener('change', async () => {
  const provider = providerSelect.value;
  const keys = await chrome.storage.local.get([
    `${provider}_apiKey`,
    `${provider}_model`,
    `${provider}_baseUrl`
  ]);

  apiKeyInput.value = keys[`${provider}_apiKey`] || '';
  modelInput.value = keys[`${provider}_model`] || '';
  baseUrlInput.value = keys[`${provider}_baseUrl`] || '';
});

// Save
saveBtn.addEventListener('click', async () => {
  const provider = providerSelect.value;

  await chrome.storage.local.set({
    activeProvider: provider,
    [`${provider}_apiKey`]: apiKeyInput.value.trim(),
    [`${provider}_model`]: modelInput.value.trim(),
    [`${provider}_baseUrl`]: baseUrlInput.value.trim(),
    presetKey: presetSelect.value,
    customPrompt: customPromptInput.value.trim()
  });

  statusEl.textContent = '已保存';
  setTimeout(() => { statusEl.textContent = ''; }, 2000);
});

loadConfig();
```

- [ ] **Step 4: Test popup**

1. Click extension icon → popup opens
2. Select a provider, enter an API Key, click Save
3. Close and reopen popup → verify fields are populated
4. Switch provider → verify fields change to that provider's config

- [ ] **Step 5: Commit**

```bash
git add ai-translator-extension/popup/
git commit -m "feat: add settings popup with provider, API key, and prompt config"
```

---

## Task 9: Keyboard Shortcut

**Files:**
- Modify: `ai-translator-extension/manifest.json`

- [ ] **Step 1: Add commands to manifest.json**

Add to `manifest.json`:

```json
{
  "commands": {
    "translate-selection": {
      "suggested_key": {
        "default": "Alt+T"
      },
      "description": "翻译选中文本"
    }
  }
}
```

- [ ] **Step 2: Add shortcut listener in background.js**

Add to the top of `background/background.js`:

```js
chrome.commands.onCommand.addListener((command) => {
  if (command === 'translate-selection') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { type: 'shortcutTranslate' });
      }
    });
  }
});
```

- [ ] **Step 3: Test shortcut**

1. Reload extension
2. Navigate to a page, select text
3. Press Alt+T → tooltip appears with translation
4. Check `chrome://extensions/shortcuts` to verify shortcut is registered

- [ ] **Step 4: Commit**

```bash
git add ai-translator-extension/manifest.json ai-translator-extension/background/background.js
git commit -m "feat: add Alt+T keyboard shortcut for translation"
```

---

## Task 10: CSS Inline Build Step

**Files:**
- Create: `ai-translator-extension/build.js` (Node script)

Since we're using ES Modules without a bundler, we need a simple build step to inline `tooltip.css` into `tooltip.js`.

- [ ] **Step 1: Write build script**

```js
// build.js
// Run: node build.js
// Inlines tooltip.css into tooltip.js
const fs = require('fs');
const path = require('path');

const cssPath = path.join(__dirname, 'content', 'tooltip.css');
const jsPath = path.join(__dirname, 'content', 'tooltip.js');

const css = fs.readFileSync(cssPath, 'utf-8');
let js = fs.readFileSync(jsPath, 'utf-8');

js = js.replace('__TOOLTIP_CSS__', css);

fs.writeFileSync(jsPath, js);
console.log('CSS inlined into tooltip.js');
```

- [ ] **Step 2: Update tooltip.js to use placeholder**

Ensure `tooltip.js` line 2 has:
```js
const CSS_TEXT = `__TOOLTIP_CSS__`;
```

- [ ] **Step 3: Run build and test**

```bash
node build.js
```

Verify tooltip.js now contains the full CSS inline.

- [ ] **Step 4: Commit**

```bash
git add ai-translator-extension/build.js
git commit -m "feat: add build script to inline CSS into tooltip.js"
```

---

## Task 11: Integration Testing & Polish

- [ ] **Step 1: End-to-end test with real API**

1. Set DeepSeek API Key in popup
2. Navigate to an English webpage
3. Select English text → verify Chinese translation appears
4. Try the chat input: "换个说法" → verify follow-up response
5. Press Alt+T on selected text → verify shortcut works
6. Press Esc → verify tooltip closes
7. Click copy → verify clipboard has translation

- [ ] **Step 2: Test edge cases**

- Select very long text (>1000 chars) → verify it works
- Select text in a `<textarea>` or `<input>` → verify tooltip appears
- Select text near the bottom of the viewport → verify tooltip repositions above
- Open two tabs, translate in both → verify conversation isolation

- [ ] **Step 3: Test provider switching**

1. Configure both DeepSeek and Kimi API Keys
2. Translate with DeepSeek → verify works
3. Switch to Kimi in popup
4. Translate again → verify uses Kimi
5. Switch to Ernie → verify handles different format

- [ ] **Step 4: Fix any issues found**

Address bugs discovered during testing.

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "fix: polish after integration testing"
```

---

## Spec Coverage Check

| Spec Requirement | Task |
|-----------------|------|
| MV3 manifest + project structure | Task 1 |
| Prompt presets (通用/学术/口语/技术) | Task 2 |
| Provider abstraction + OpenAI compat | Task 3 |
| Ernie provider + provider registry (5 providers) | Task 4 |
| Background service worker (translate + chat) | Task 5 |
| Selection detection | Task 6 |
| Tooltip UI (Shadow DOM, streaming, drag, copy) | Task 7 |
| Popup settings panel | Task 8 |
| Keyboard shortcut (Alt+T) | Task 9 |
| CSS inline build | Task 10 |
| Integration testing | Task 11 |
| CORS handling (background worker) | Task 5 |
| chrome.storage.local for config | Task 8 |
| Multi-turn conversation | Tasks 5, 7 |
| Mimo provider | Task 4 |
