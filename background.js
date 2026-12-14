/* GCP Project Color Coder — background (service worker in Chrome, event page in Firefox). */
'use strict';

function sendToActiveTab(message) {
  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    var tab = tabs && tabs[0];
    if (!tab || tab.id == null) return;
    chrome.tabs.sendMessage(tab.id, message, function () {
      void chrome.runtime.lastError; // tab has no content script (not a GCP page) — ignore
    });
  });
}

// Keyboard shortcuts (manifest "commands"; rebind at chrome://extensions/shortcuts)
chrome.commands.onCommand.addListener(function (command) {
  if (command === 'toggle-coloring') sendToActiveTab({ type: 'gcc:togglePaused' });
  else if (command === 'open-settings') chrome.runtime.openOptionsPage();
});

// Show a small "paused" badge on the toolbar icon of tabs where coloring is paused
chrome.runtime.onMessage.addListener(function (msg, sender) {
  if (!msg || msg.type !== 'gcc:pausedChanged' || !sender || !sender.tab) return;
  var tabId = sender.tab.id;
  chrome.action.setBadgeText({ tabId: tabId, text: msg.paused ? 'II' : '' });
  if (msg.paused && chrome.action.setBadgeBackgroundColor) {
    chrome.action.setBadgeBackgroundColor({ tabId: tabId, color: '#5f6368' });
  }
});
