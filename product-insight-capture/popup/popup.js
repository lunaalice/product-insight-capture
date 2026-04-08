document.getElementById('openPanelBtn').addEventListener('click', function() {
  chrome.tabs.create({ url: chrome.runtime.getURL('panel/panel.html') });
  window.close();
});
