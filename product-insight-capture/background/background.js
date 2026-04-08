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
    analyzeInsights(message.selectedIds).then(sendResponse).catch(err => sendResponse({ error: err.message }));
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

const PROVIDER_CONFIGS = {
  deepseek: { baseUrl: 'https://api.deepseek.com', defaultModel: 'deepseek-chat' },
  qwen: { baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', defaultModel: 'qwen-turbo' },
  kimi: { baseUrl: 'https://api.moonshot.cn/v1', defaultModel: 'moonshot-v1-8k' },
  mimo: { baseUrl: 'https://api.mimo.com/v1', defaultModel: 'mimo' }
};

async function analyzeInsights(selectedIds) {
  const records = await getRecords();

  // If selectedIds provided, analyze only those; otherwise all active
  var targetRecords;
  if (selectedIds && selectedIds.length > 0) {
    targetRecords = records.filter(r => selectedIds.indexOf(r.id) !== -1);
  } else {
    targetRecords = records.filter(r => !r.completed);
  }

  if (targetRecords.length < 1) {
    return { result: '没有可分析的记录，请先选择至少 1 条记录。' };
  }

  const recordsText = targetRecords.map(r => {
    const tags = (r.tags || []).join(', ');
    const source = r.sourceUrl ? ' | 来源: ' + r.sourceUrl : '';
    const date = new Date(r.createdAt).toLocaleDateString('zh-CN');
    return '- [' + tags + '] ' + r.content + source + ' (' + date + ')';
  }).join('\n');

  const prompt = ANALYSIS_PROMPT.replace('%s', recordsText);

  // Read from insight-specific config (decoupled from translation plugin)
  const storage = await chrome.storage.local.get(['insight_activeProvider']);
  const providerKey = storage.insight_activeProvider || 'deepseek';

  const config = await chrome.storage.local.get([
    'insight_' + providerKey + '_apiKey', 'insight_' + providerKey + '_model', 'insight_' + providerKey + '_baseUrl'
  ]);

  const apiKey = config['insight_' + providerKey + '_apiKey'];
  if (!apiKey) {
    return { error: '请先在插件弹窗中配置 API Key' };
  }

  const pc = PROVIDER_CONFIGS[providerKey] || PROVIDER_CONFIGS.deepseek;
  const baseUrl = config['insight_' + providerKey + '_baseUrl'] || pc.baseUrl;
  const model = config['insight_' + providerKey + '_model'] || pc.defaultModel;

  const response = await fetch(baseUrl + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + apiKey
    },
    body: JSON.stringify({
      model: model,
      messages: [{ role: 'user', content: prompt }],
      stream: false
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    return { error: 'AI 分析失败 (' + response.status + '): ' + errText };
  }

  const data = await response.json();
  const result = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '分析结果为空';
  return { result: result };
}

// === Utils ===
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
