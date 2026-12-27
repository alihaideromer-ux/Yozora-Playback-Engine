'use strict';

var list = document.getElementById('items');
var status = document.getElementById('status');

function shortTime(value) {
  try { return new Date(value).toLocaleTimeString(); } catch (error) { return ''; }
}

function render(items) {
  list.textContent = '';
  items = Array.isArray(items) ? items : [];
  status.textContent = items.length
    ? items.length + ' candidate playlist URL(s) captured in this browser session.'
    : 'No .m3u8 requests captured yet. Open a provider page and start an episode.';
  if (!items.length) {
    var empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'Captured playlist requests will appear here.';
    list.appendChild(empty);
    return;
  }
  items.forEach(function (item) {
    var card = document.createElement('section');
    card.className = 'item';
    var url = document.createElement('div');
    url.className = 'url';
    url.textContent = item.url;
    var meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = (item.type || 'request') + ' · ' + shortTime(item.capturedAt);
    var actions = document.createElement('div');
    actions.className = 'actions';
    var copy = document.createElement('button');
    copy.className = 'primary';
    copy.textContent = 'Copy playlist URL';
    copy.addEventListener('click', function () {
      navigator.clipboard.writeText(item.url).then(function () {
        status.textContent = 'Copied. Paste the URL into Yozora Playlist Inspector.';
      }).catch(function () {
        status.textContent = 'Clipboard access failed. Open the URL entry to copy it manually.';
      });
    });
    var open = document.createElement('button');
    open.textContent = 'Open URL';
    open.addEventListener('click', function () {
      chrome.tabs.create({ url: item.url, active: true });
    });
    actions.appendChild(copy);
    actions.appendChild(open);
    card.appendChild(url);
    card.appendChild(meta);
    card.appendChild(actions);
    list.appendChild(card);
  });
}

function refresh() {
  chrome.storage.local.get({ candidates: [] }, function (data) {
    render(data.candidates || []);
  });
}

document.getElementById('clear').addEventListener('click', function () {
  chrome.storage.local.set({ candidates: [] }, refresh);
});

chrome.storage.onChanged.addListener(function (changes, area) {
  if (area === 'local' && changes.candidates) render(changes.candidates.newValue || []);
});

refresh();
