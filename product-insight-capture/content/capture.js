// content/capture.js
const CAPTURE_CSS = `__CAPTURE_CSS__`;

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
