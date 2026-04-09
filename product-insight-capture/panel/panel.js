// panel/panel.js
var allRecords = [];
var activeFilter = 'all';
var selectedForAnalysis = {};  // id -> true
var openTagPopover = null;     // currently open tag popover record id

document.addEventListener('DOMContentLoaded', async function() {
  await loadRecords();
  await renderTabs();
  renderNewRecordTags();
  renderRecords();
  bindEvents();
});

function bindEvents() {
  document.getElementById('analyzeSelectedBtn').addEventListener('click', function() { runAnalysis(true); });
  document.getElementById('analyzeAllBtn').addEventListener('click', function() { runAnalysis(false); });
  document.getElementById('exportBtn').addEventListener('click', exportMarkdown);
  document.getElementById('deleteCompletedBtn').addEventListener('click', deleteCompleted);
  document.getElementById('addTagBtn').addEventListener('click', addCustomTag);
  document.getElementById('addRecordBtn').addEventListener('click', addNewRecord);

  // Close popover on outside click
  document.addEventListener('click', function(e) {
    if (openTagPopover && !e.target.closest('.tag-popover') && !e.target.closest('.tag-edit-btn')) {
      closeTagPopover();
    }
  });
}

async function loadRecords() {
  try {
    allRecords = await chrome.runtime.sendMessage({ type: 'getRecords' });
    if (!Array.isArray(allRecords)) allRecords = [];
  } catch (e) {
    allRecords = [];
  }
}

// === New Record Bar ===
var newRecordSelectedTags = [];

async function renderNewRecordTags() {
  var container = document.getElementById('newRecordTags');
  var tags = ['需求', 'Bug', '灵感', '竞品', '反馈', '待办'];
  try {
    var response = await chrome.runtime.sendMessage({ type: 'getTags' });
    if (response && response.length) tags = response;
  } catch (e) { /* use fallback */ }

  container.innerHTML = '';
  newRecordSelectedTags = [];

  // Default to current filter tag if not 'all'
  if (activeFilter !== 'all') {
    newRecordSelectedTags.push(activeFilter);
  }

  tags.forEach(function(tag) {
    var chip = document.createElement('span');
    chip.className = 'tag-chip' + (newRecordSelectedTags.indexOf(tag) !== -1 ? ' selected' : '');
    chip.textContent = tag;
    chip.addEventListener('click', function() {
      var idx = newRecordSelectedTags.indexOf(tag);
      if (idx !== -1) {
        newRecordSelectedTags.splice(idx, 1);
        chip.classList.remove('selected');
      } else {
        newRecordSelectedTags.push(tag);
        chip.classList.add('selected');
      }
    });
    container.appendChild(chip);
  });
}

async function addNewRecord() {
  var input = document.getElementById('newRecordInput');
  var content = input.value.trim();
  if (!content) return;

  var record = {
    content: content,
    sourceUrl: '',
    sourceTitle: '',
    tags: newRecordSelectedTags.slice()
  };

  try {
    await chrome.runtime.sendMessage({ type: 'saveRecord', record: record });
    input.value = '';
    newRecordSelectedTags = [];
    await loadRecords();
    await renderTabs();
    renderNewRecordTags();
    renderRecords();
  } catch (e) {
    alert('保存失败: ' + e.message);
  }
}

// === Tabs ===
async function renderTabs() {
  var tabsEl = document.getElementById('tabs');
  var tags = ['需求', 'Bug', '灵感', '竞品', '反馈', '待办'];
  try {
    var response = await chrome.runtime.sendMessage({ type: 'getTags' });
    if (response && response.length) tags = response;
  } catch (e) { /* use fallback */ }

  tabsEl.innerHTML = '';

  var allTab = document.createElement('span');
  allTab.className = 'tab' + (activeFilter === 'all' ? ' active' : '');
  allTab.textContent = '全部(' + allRecords.length + ')';
  allTab.addEventListener('click', function() { activeFilter = 'all'; renderTabs(); renderNewRecordTags(); renderRecords(); });
  tabsEl.appendChild(allTab);

  tags.forEach(function(tag) {
    var count = allRecords.filter(function(r) { return !r.completed && (r.tags || []).indexOf(tag) !== -1; }).length;
    var tab = document.createElement('span');
    tab.className = 'tab' + (activeFilter === tag ? ' active' : '');
    tab.textContent = tag + '(' + count + ')';
    tab.addEventListener('click', function() { activeFilter = tag; renderTabs(); renderNewRecordTags(); renderRecords(); });
    tabsEl.appendChild(tab);
  });
}

// === Records ===
function renderRecords() {
  var listEl = document.getElementById('recordList');
  var records = allRecords.slice();

  if (activeFilter !== 'all') {
    records = records.filter(function(r) { return (r.tags || []).indexOf(activeFilter) !== -1; });
  }

  records.sort(function(a, b) {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return b.createdAt - a.createdAt;
  });

  if (records.length === 0) {
    listEl.innerHTML = '<div class="empty-state"><span>暂无记录</span></div>';
    return;
  }

  listEl.innerHTML = '';
  records.forEach(function(record) {
    var item = document.createElement('div');
    item.className = 'record-item' + (record.completed ? ' completed' : '');

    var date = new Date(record.createdAt).toLocaleDateString('zh-CN');
    var recordTags = record.tags || [];
    var sourceLink = record.sourceUrl
      ? '<a href="' + escapeHtml(record.sourceUrl) + '" target="_blank" title="' + escapeHtml(record.sourceTitle || '') + '">来源</a>'
      : '';
    var isSelected = selectedForAnalysis[record.id];

    // Build tag display: existing tags + edit button
    var tagsHtml = '<span class="record-tags-inline">';
    recordTags.forEach(function(t) {
      tagsHtml += '<span class="tag-label">' + escapeHtml(t) + '</span>';
    });
    tagsHtml += '<span class="tag-label tag-edit-btn" data-record-id="' + record.id + '" title="编辑标签">+</span>';
    tagsHtml += '</span>';

    item.innerHTML =
      '<input type="checkbox" class="record-select" ' + (isSelected ? 'checked' : '') + ' title="选择用于AI分析" />' +
      '<div class="record-body">' +
        '<div class="record-content">' + escapeHtml(record.content) + '</div>' +
        '<div class="record-meta">' +
          tagsHtml +
          '<span>' + date + '</span>' +
          sourceLink +
        '</div>' +
      '</div>' +
      '<div class="record-actions">' +
        '<button class="record-toggle" title="' + (record.completed ? '标记未完成' : '标记完成') + '">' +
          (record.completed ? '↩' : '✓') +
        '</button>' +
        '<button class="record-delete" title="删除">&times;</button>' +
      '</div>';

    // Analysis selection checkbox
    var selectCb = item.querySelector('.record-select');
    selectCb.addEventListener('change', function() {
      if (selectCb.checked) {
        selectedForAnalysis[record.id] = true;
      } else {
        delete selectedForAnalysis[record.id];
      }
    });

    // Tag edit button
    var editBtn = item.querySelector('.tag-edit-btn');
    editBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      openTagEditor(record, editBtn);
    });

    // Toggle complete
    var toggleBtn = item.querySelector('.record-toggle');
    toggleBtn.addEventListener('click', async function() {
      var newCompleted = !record.completed;
      await chrome.runtime.sendMessage({
        type: 'updateRecord',
        id: record.id,
        updates: { completed: newCompleted }
      });
      record.completed = newCompleted;
      record.completedAt = newCompleted ? Date.now() : null;
      renderTabs();
      renderRecords();
    });

    // Delete
    var deleteBtn = item.querySelector('.record-delete');
    deleteBtn.addEventListener('click', async function() {
      await chrome.runtime.sendMessage({ type: 'deleteRecord', id: record.id });
      allRecords = allRecords.filter(function(r) { return r.id !== record.id; });
      delete selectedForAnalysis[record.id];
      renderTabs();
      renderRecords();
    });

    listEl.appendChild(item);
  });
}

// === Tag Popover Editor ===
function closeTagPopover() {
  if (openTagPopover) {
    openTagPopover.remove();
    openTagPopover = null;
  }
}

async function openTagEditor(record, anchorEl) {
  closeTagPopover();

  var tags = ['需求', 'Bug', '灵感', '竞品', '反馈', '待办'];
  try {
    var response = await chrome.runtime.sendMessage({ type: 'getTags' });
    if (response && response.length) tags = response;
  } catch (e) { /* use fallback */ }

  var currentTags = (record.tags || []).slice();

  var popover = document.createElement('div');
  popover.className = 'tag-popover';
  popover.innerHTML = '<div class="tag-popover-title">标签分类</div><div class="tag-popover-chips"></div>';

  var chipsContainer = popover.querySelector('.tag-popover-chips');

  tags.forEach(function(tag) {
    var chip = document.createElement('span');
    chip.className = 'tag-chip' + (currentTags.indexOf(tag) !== -1 ? ' selected' : '');
    chip.textContent = tag;
    chip.addEventListener('click', async function() {
      var idx = currentTags.indexOf(tag);
      if (idx !== -1) {
        currentTags.splice(idx, 1);
        chip.classList.remove('selected');
      } else {
        currentTags.push(tag);
        chip.classList.add('selected');
      }
      // Save immediately
      await chrome.runtime.sendMessage({
        type: 'updateRecord',
        id: record.id,
        updates: { tags: currentTags.slice() }
      });
      record.tags = currentTags.slice();
      renderTabs();
      // Update inline tag display without full re-render
      var tagsInline = anchorEl.parentElement;
      var tagLabels = tagsInline.querySelectorAll('.tag-label:not(.tag-edit-btn)');
      tagLabels.forEach(function(el) { el.remove(); });
      var editBtn = tagsInline.querySelector('.tag-edit-btn');
      currentTags.forEach(function(t) {
        var label = document.createElement('span');
        label.className = 'tag-label';
        label.textContent = t;
        tagsInline.insertBefore(label, editBtn);
      });
      // If no tags, show hint
      if (currentTags.length === 0) {
        editBtn.textContent = '分类';
      } else {
        editBtn.textContent = '+';
      }
    });
    chipsContainer.appendChild(chip);
  });

  // Position popover
  var rect = anchorEl.getBoundingClientRect();
  popover.style.top = (rect.bottom + window.scrollY + 4) + 'px';
  popover.style.left = Math.max(8, rect.left + window.scrollX - 60) + 'px';
  document.body.appendChild(popover);
  openTagPopover = popover;
}

// === AI Analysis ===
async function runAnalysis(selectedOnly) {
  var resultEl = document.getElementById('analysisResult');
  resultEl.innerHTML = '<div class="analysis-loading">AI 分析中，请稍候...</div>';

  var selectedIds = [];
  if (selectedOnly) {
    selectedIds = Object.keys(selectedForAnalysis);
    if (selectedIds.length === 0) {
      resultEl.innerHTML = '<div class="analysis-placeholder"><p>请先勾选要分析的记录</p></div>';
      return;
    }
  }

  try {
    var response = await chrome.runtime.sendMessage({
      type: 'analyzeInsights',
      selectedIds: selectedIds
    });
    if (response.error) {
      resultEl.innerHTML = '<div class="analysis-placeholder"><p>' + escapeHtml(response.error) + '</p></div>';
    } else {
      resultEl.innerHTML = formatAnalysis(response.result);
    }
  } catch (e) {
    resultEl.innerHTML = '<div class="analysis-placeholder"><p>分析失败: ' + escapeHtml(e.message) + '</p></div>';
  }
}

function formatAnalysis(text) {
  var html = escapeHtml(text);
  html = html.replace(/^#{1,3}\s*(.+)$/gm, '<h3>$1</h3>');
  html = html.replace(/^- (.+)$/gm, '<li>$1</li>');
  html = html.replace(/(<li>.*<\/li>\n?)+/g, '<ul>$&</ul>');
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\n{2,}/g, '</p><p>');
  html = '<p>' + html + '</p>';
  html = html.replace(/<p><h3>/g, '<h3>').replace(/<\/h3><\/p>/g, '</h3>');
  html = html.replace(/<p><ul>/g, '<ul>').replace(/<\/ul><\/p>/g, '</ul>');
  return html;
}

// === Export ===
function exportMarkdown() {
  var grouped = {};
  allRecords.forEach(function(r) {
    var tags = (r.tags || []).length > 0 ? r.tags : ['未分类'];
    tags.forEach(function(tag) {
      if (!grouped[tag]) grouped[tag] = [];
      grouped[tag].push(r);
    });
  });

  var md = '# 产品洞察清单 - ' + new Date().toLocaleDateString('zh-CN') + '\n\n';

  Object.keys(grouped).forEach(function(tag) {
    var incomplete = grouped[tag].filter(function(r) { return !r.completed; });
    if (incomplete.length > 0) {
      md += '## ' + tag + ' (' + incomplete.length + ')\n';
      incomplete.forEach(function(r) {
        var date = new Date(r.createdAt).toLocaleDateString('zh-CN');
        md += '- [ ] ' + r.content + '\n';
        if (r.sourceUrl) md += '  - 来源：' + r.sourceUrl + '\n';
        md += '  - 时间：' + date + '\n';
      });
      md += '\n';
    }
  });

  var completed = allRecords.filter(function(r) { return r.completed; });
  if (completed.length > 0) {
    md += '## 已完成 (' + completed.length + ')\n';
    completed.forEach(function(r) {
      md += '- [x] ' + r.content + '\n';
    });
  }

  var blob = new Blob([md], { type: 'text/markdown' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'product-insights-' + new Date().toISOString().slice(0, 10) + '.md';
  a.click();
  URL.revokeObjectURL(url);
}

// === Actions ===
async function deleteCompleted() {
  await chrome.runtime.sendMessage({ type: 'deleteCompleted' });
  allRecords = allRecords.filter(function(r) { return !r.completed; });
  // Clear selection for deleted
  Object.keys(selectedForAnalysis).forEach(function(id) {
    if (!allRecords.find(function(r) { return r.id === id; })) {
      delete selectedForAnalysis[id];
    }
  });
  renderTabs();
  renderRecords();
}

async function addCustomTag() {
  var tag = prompt('输入新标签名称：');
  if (!tag || !tag.trim()) return;
  try {
    await chrome.runtime.sendMessage({ type: 'addTag', tag: tag.trim() });
    await renderTabs();
    renderNewRecordTags();
  } catch (e) {
    alert('添加标签失败');
  }
}

function escapeHtml(str) {
  var div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
