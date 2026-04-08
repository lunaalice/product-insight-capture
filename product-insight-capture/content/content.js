// Built by build.js — do not edit directly
// content/capture.js
const CAPTURE_CSS = `/* content/capture.css */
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
`;

class CapturePopup {
  constructor() {
    this.host = document.createElement('div');
    this.host.className = 'insight-capture-root';
    this.shadow = this.host.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = CAPTURE_CSS;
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
    this.container.innerHTML =
      '<div class="header">' +
        '<span>记录洞察</span>' +
        '<button class="close-btn">&times;</button>' +
      '</div>' +
      '<div class="body">' +
        '<textarea class="textarea" placeholder="记录你的想法..."></textarea>' +
        '<div class="source-row" style="display:none;">' +
          '<span class="source-url"></span>' +
          '<button class="source-remove">&times;</button>' +
        '</div>' +
        '<div class="tags-row"></div>' +
      '</div>' +
      '<div class="footer">' +
        '<button class="save-btn">保存</button>' +
      '</div>';

    this.closeBtn = this.container.querySelector('.close-btn');
    this.textarea = this.container.querySelector('.textarea');
    this.sourceRow = this.container.querySelector('.source-row');
    this.sourceUrlEl = this.container.querySelector('.source-url');
    this.sourceRemoveBtn = this.container.querySelector('.source-remove');
    this.tagsRow = this.container.querySelector('.tags-row');
    this.saveBtn = this.container.querySelector('.save-btn');
  }

  async _loadTags() {
    let tags = ['需求', 'Bug', '灵感', '竞品', '反馈', '待办'];
    try {
      const response = await chrome.runtime.sendMessage({ type: 'getTags' });
      if (response && response.length) tags = response;
    } catch (e) { /* use fallback */ }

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

  show({ selectedText, sourceUrl, sourceTitle }) {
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
      content: content,
      sourceUrl: this.sourceUrl,
      sourceTitle: this.sourceTitle,
      tags: [...this.selectedTags]
    };

    try {
      await chrome.runtime.sendMessage({ type: 'saveRecord', record: record });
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
  style.textContent =
    '.toast { position: fixed; bottom: 30px; left: 50%; transform: translateX(-50%);' +
    'z-index: 2147483647; background: #333; color: #fff; padding: 10px 24px;' +
    'border-radius: 6px; font-size: 14px;' +
    'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }';
  const div = document.createElement('div');
  div.className = 'toast';
  div.textContent = message;
  shadow.appendChild(style);
  shadow.appendChild(div);
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2000);
}


// content/content.js — merged with capture.js at build time
// This file is the entry point. capture.js provides CapturePopup class.

let popup = null;

function getSelectionInfo() {
  const sel = window.getSelection();
  const text = sel.toString().trim();
  return { text: text };
}

function openCapture(options) {
  options = options || {};
  if (popup) popup.remove();
  popup = new CapturePopup();
  const sel = getSelectionInfo();
  const selectedText = options.selectedText || sel.text;
  const sourceUrl = options.sourceUrl || (selectedText ? window.location.href : '');
  const sourceTitle = options.sourceTitle || (selectedText ? document.title : '');
  popup.show({ selectedText: selectedText, sourceUrl: sourceUrl, sourceTitle: sourceTitle });
}

// Listen for messages from background (shortcut or context menu)
chrome.runtime.onMessage.addListener(function(message) {
  if (message.type === 'openCapture') {
    openCapture({
      selectedText: message.selectedText,
      sourceUrl: message.sourceUrl,
      sourceTitle: message.sourceTitle
    });
  }
});

// Fallback: direct Alt+N in content script
document.addEventListener('keydown', function(e) {
  if (e.altKey && e.key === 'n') {
    e.preventDefault();
    openCapture();
  }
});
