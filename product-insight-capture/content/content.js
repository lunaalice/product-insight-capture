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
