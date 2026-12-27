'use strict';

var MAX_ITEMS = 30;
var HLS_PATTERN = /\.m3u8(?:$|[?#])/i;

function remember(details) {
  if (!details || !HLS_PATTERN.test(details.url || '')) return;
  if (details.tabId < 0) return;

  chrome.storage.local.get({ candidates: [] }, function (data) {
    var items = Array.isArray(data.candidates) ? data.candidates : [];
    var next = {
      url: details.url,
      tabId: details.tabId,
      type: details.type || 'other',
      capturedAt: Date.now(),
      requestId: details.requestId || ''
    };
    items = items.filter(function (item) { return item.url !== next.url; });
    items.unshift(next);
    chrome.storage.local.set({ candidates: items.slice(0, MAX_ITEMS) });
  });
}

// Passive observation only: this listener never blocks, redirects, or edits requests.
chrome.webRequest.onBeforeRequest.addListener(
  remember,
  { urls: ['<all_urls>'], types: ['xmlhttprequest', 'media', 'other'] }
);

chrome.runtime.onInstalled.addListener(function () {
  chrome.storage.local.get({ candidates: [] }, function (data) {
    if (!Array.isArray(data.candidates)) chrome.storage.local.set({ candidates: [] });
  });
});
