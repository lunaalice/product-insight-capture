# AI 划词翻译浏览器插件 — 设计文档

## 概述

一个 AI 驱动的浏览器划词翻译插件，支持调用国内多家大模型 API 进行翻译。用户选中网页文本后，弹出浮窗展示翻译结果，支持多轮对话追问。

## 目标用户

个人自用。

## 目标平台

Chromium 系通用（Chrome / Edge / Arc）。

---

## 项目结构

```
ai-translator-extension/
├── manifest.json          # MV3 配置
├── popup/                 # 设置面板
│   ├── popup.html
│   ├── popup.js
│   └── popup.css
├── content/               # 内容脚本（划词检测 + 浮窗渲染）
│   ├── content.js
│   ├── selection.js       # 选区检测逻辑
│   ├── tooltip.js         # 浮窗 UI 渲染
│   └── tooltip.css
├── background/            # Service Worker（API 调用、消息中转）
│   └── background.js
├── providers/             # 各厂商 API 适配层
│   ├── base.js            # 统一接口抽象
│   ├── deepseek.js
│   ├── qwen.js            # 通义千问
│   ├── kimi.js
│   ├── ernie.js           # 文心一言
│   └── mimo.js
├── prompts/               # 翻译 Prompt 预设
│   └── presets.js
└── icons/                 # 插件图标
```

---

## 核心交互流程

### 划词翻译

1. 用户选中文本
2. content script 检测选区变化，取消上一次翻译（如有）
3. 弹出浮窗，显示「翻译中...」
4. content → background 发送消息（文本、源语言、目标语言、厂商、prompt）
5. background 调用对应厂商 API
6. 返回结果 → content 渲染到浮窗
7. 浮窗提供：翻译结果 + 复制按钮 + 追问输入框

### 快捷键触发

- 快捷键（如 Alt+T）触发时，取当前页面选中文本，执行翻译流程

### 多轮对话

- 浮窗底部输入框支持追问（如"换个说法"）
- 追问时带上之前的翻译结果作为上下文
- 对话内容暂存于内存，关闭浮窗即清空

---

## Provider 适配层

### 统一接口

```js
class BaseProvider {
  constructor(apiKey, baseUrl, model) {}
  async translate(text, { from, to, systemPrompt }) {} // 返回翻译结果
  async chat(messages) {}                              // 多轮对话
}
```

### 各厂商适配

| 厂商 | API 协议 | 处理方式 |
|------|---------|---------|
| DeepSeek | OpenAI 兼容 | 共用请求逻辑，配置 baseUrl + model |
| 通义千问 | OpenAI 兼容 | 同上 |
| Kimi | OpenAI 兼容 | 同上 |
| Mimo | OpenAI 兼容 | 同上 |
| 文心一言 | 自有格式 | 单独适配请求体和响应解析 |

OpenAI 兼容的四家厂商共享一套请求逻辑，通过配置区分。

---

## 浮窗 UI

```
┌──────────────────────────────────┐
│  原始文本：Hello world           │
│─────────────────────────────────│
│  翻译结果：你好世界               │  （支持流式逐字输出）
│                                  │
│  [复制]                          │
│─────────────────────────────────│
│  追问翻译结果...        [发送]   │
└──────────────────────────────────┘
```

- 定位在选区附近，自动避免超出视口
- 支持 SSE 流式输出，结果逐字显示
- 使用 Shadow DOM 隔离样式
- 可拖动
- Esc 或点击外部关闭

---

## 设置面板（popup）

- 厂商选择 + 对应 API Key 输入
- 默认翻译方向（自动检测 / 中↔英 / 自定义）
- Prompt 预设选择 + 自定义 prompt 编辑
- 快捷键配置

---

## Prompt 预设

预设几种翻译风格：

- **通用**：标准翻译
- **学术**：保留术语，正式表达
- **口语化**：自然流畅，适合日常
- **技术文档**：保留技术术语不翻译

用户可自定义 prompt，或在预设基础上修改。

---

## 技术选型

| 项目 | 选择 | 理由 |
|------|------|------|
| 清单版本 | Manifest V3 | Chrome 已停止 MV2 支持 |
| 语言 | 原生 JS | 个人项目，简单直接 |
| 构建工具 | 无（ES Modules） | 项目简单，不需要打包 |
| API 通信 | fetch + SSE | 各厂商 API 都支持 |
| 存储 | chrome.storage.local | 存 API Key 和配置 |
| UI | Shadow DOM + 原生 CSS | 避免与页面样式冲突 |

---

## CORS 处理

background Service Worker 发起 API 请求，不受 CORS 限制。content script 通过 `chrome.runtime.sendMessage` 与 background 通信。

---

## 数据存储

使用 `chrome.storage.local` 存储：

- 各厂商 API Key
- 当前选中的厂商和模型
- 默认翻译方向
- 自定义 prompt
- 快捷键配置

不需要远程存储，所有数据本地保存。
