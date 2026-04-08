var providerSelect = document.getElementById('provider');
var apiKeyInput = document.getElementById('apiKey');
var modelInput = document.getElementById('model');
var baseUrlInput = document.getElementById('baseUrl');
var saveBtn = document.getElementById('saveBtn');
var statusEl = document.getElementById('status');

document.getElementById('openPanelBtn').addEventListener('click', function() {
  chrome.tabs.create({ url: chrome.runtime.getURL('panel/panel.html') });
  window.close();
});

async function loadConfig() {
  var data = await chrome.storage.local.get(['insight_activeProvider', 'insight_presetKey']);
  var provider = data.insight_activeProvider || 'deepseek';
  providerSelect.value = provider;
  await loadProviderFields(provider);
}

async function loadProviderFields(provider) {
  var keys = await chrome.storage.local.get([
    'insight_' + provider + '_apiKey',
    'insight_' + provider + '_model',
    'insight_' + provider + '_baseUrl'
  ]);
  apiKeyInput.value = keys['insight_' + provider + '_apiKey'] || '';
  modelInput.value = keys['insight_' + provider + '_model'] || '';
  baseUrlInput.value = keys['insight_' + provider + '_baseUrl'] || '';
}

providerSelect.addEventListener('change', function() {
  loadProviderFields(providerSelect.value);
});

saveBtn.addEventListener('click', async function() {
  var provider = providerSelect.value;
  await chrome.storage.local.set({
    insight_activeProvider: provider,
    ['insight_' + provider + '_apiKey']: apiKeyInput.value.trim(),
    ['insight_' + provider + '_model']: modelInput.value.trim(),
    ['insight_' + provider + '_baseUrl']: baseUrlInput.value.trim()
  });
  statusEl.textContent = '已保存';
  setTimeout(function() { statusEl.textContent = ''; }, 2000);
});

loadConfig();
