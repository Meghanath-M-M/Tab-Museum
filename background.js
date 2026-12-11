const tabKey = (tabId, field) => `${field}_${tabId}`;
const MAX_AUCTIONED_TABS = 6;
const MAX_CLIPBOARD_HISTORY = 6;

const lastCapturedUrls = new Map();
let captureTimeout = null;
let mutationQueue = Promise.resolve();

function enqueueMutation(task) {
  const next = mutationQueue.then(task, task);
  mutationQueue = next.catch(() => {});
  return next;
}

function isInternalUrl(url) {
  return !url || url.startsWith('chrome://') || url.startsWith('chrome-extension://') || url.startsWith('devtools://');
}

function looksLikeSecret(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return false;
  const secretPatterns = [
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    /\bAIza[0-9A-Za-z_-]{20,}\b/,
    /\bsk-[A-Za-z0-9_-]{16,}\b/,
    /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/,
    /\bAKIA[0-9A-Z]{16}\b/,
    /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
    /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
    /\bBearer\s+[A-Za-z0-9._-]{16,}\b/i,
    /\b(password|passwd|pwd|secret|api[_-]?key|access[_-]?token)\s*[:=]\s*\S+/i
  ];
  return secretPatterns.some((pattern) => pattern.test(text));
}

async function openOrFocusMuseum() {
  const museumUrl = chrome.runtime.getURL('museum.html');
  try {
    const existingTabs = await chrome.tabs.query({ url: museumUrl });
    if (existingTabs && existingTabs.length > 0) {
      const museumTab = existingTabs[0];
      if (museumTab.windowId !== undefined && museumTab.windowId !== chrome.windows.WINDOW_ID_NONE) {
        const win = await chrome.windows.get(museumTab.windowId);
        if (win.state === 'minimized') {
          await chrome.windows.update(museumTab.windowId, { state: 'normal', focused: true });
        } else {
          await chrome.windows.update(museumTab.windowId, { focused: true });
        }
      }
      await chrome.tabs.update(museumTab.id, { active: true });
      return;
    }
  } catch (err) {
    console.warn('Unable to focus existing museum tab, opening a new one:', err);
  }
  await chrome.tabs.create({ url: museumUrl });
}

chrome.action.onClicked.addListener(() => {
  openOrFocusMuseum();
});

function upsertTabMeta(tab, preserveCreatedAt = true) {
  if (!tab || typeof tab.id !== 'number' || tab.id < 0) return Promise.resolve();
  const url = tab.url || tab.pendingUrl;
  if (isInternalUrl(url)) return Promise.resolve();

  return enqueueMutation(async () => {
    const { live_tab_meta: liveMeta = {} } = await chrome.storage.local.get(['live_tab_meta']);
    const existing = liveMeta[String(tab.id)];
    liveMeta[String(tab.id)] = {
      title: tab.title || existing?.title || 'Unknown Artifact',
      url: url || existing?.url || '',
      createdAt: preserveCreatedAt && existing?.createdAt ? existing.createdAt : Date.now()
    };
    await chrome.storage.local.set({ live_tab_meta: liveMeta });
  });
}

async function seedAndPruneArtifacts() {
  return enqueueMutation(async () => {
    try {
      const [openTabs, allStorage] = await Promise.all([
        chrome.tabs.query({}),
        chrome.storage.local.get(null)
      ]);

      const openTabIds = new Set();
      const liveMeta = { ...(allStorage.live_tab_meta || {}) };
      const now = Date.now();

      for (const tab of openTabs) {
        if (typeof tab.id !== 'number' || tab.id < 0) continue;
        const url = tab.url || tab.pendingUrl;
        if (isInternalUrl(url)) continue;
        const idStr = String(tab.id);
        openTabIds.add(idStr);
        if (!liveMeta[idStr]) {
          liveMeta[idStr] = {
            title: tab.title || 'Unknown Artifact',
            url,
            createdAt: typeof tab.lastAccessed === 'number' ? Math.min(tab.lastAccessed, now) : now
          };
        } else {
          liveMeta[idStr].title = tab.title || liveMeta[idStr].title;
          liveMeta[idStr].url = url || liveMeta[idStr].url;
        }
      }

      for (const idStr of Object.keys(liveMeta)) {
        if (!openTabIds.has(idStr)) {
          delete liveMeta[idStr];
        }
      }

      const keepIds = new Set(openTabIds);
      for (const closed of allStorage.auctioned_tabs || []) {
        if (closed && closed.id !== undefined) {
          keepIds.add(String(closed.id));
        }
      }

      const keysToRemove = Object.keys(allStorage).filter((key) => {
        const match = /^(?:screenshot|title|url)_(.+)$/.exec(key);
        return match && !keepIds.has(match[1]);
      });

      await chrome.storage.local.set({ live_tab_meta: liveMeta });
      if (keysToRemove.length > 0) {
        await chrome.storage.local.remove(keysToRemove);
      }
    } catch (err) {
      console.warn('Failed to seed/prune artifacts:', err);
    }
  });
}

async function captureActiveTab() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs || tabs.length === 0) return;
    const tab = tabs[0];

    if (isInternalUrl(tab.url)) return;

    await upsertTabMeta(tab, true);

    const screenshotKey = tabKey(tab.id, 'screenshot');
    const urlKey = tabKey(tab.id, 'url');
    const titleKey = tabKey(tab.id, 'title');

    // Only capture once per tab URL change
    if (lastCapturedUrls.get(tab.id) === tab.url) {
      return;
    }
    const existing = await chrome.storage.local.get([screenshotKey, urlKey]);
    if (existing[screenshotKey] && existing[urlKey] === tab.url) {
      lastCapturedUrls.set(tab.id, tab.url);
      return;
    }

    chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 75 }, (dataUrl) => {
      if (chrome.runtime.lastError || !dataUrl) {
        console.log('Capture failed', chrome.runtime.lastError);
        return;
      }
      lastCapturedUrls.set(tab.id, tab.url);
      chrome.storage.local.set({
        [screenshotKey]: dataUrl,
        [titleKey]: tab.title,
        [urlKey]: tab.url
      });
    });
  } catch (err) {
    console.error('Error capturing tab', err);
  }
}

function scheduleCapture() {
  if (captureTimeout) clearTimeout(captureTimeout);
  captureTimeout = setTimeout(() => {
    captureActiveTab();
  }, 1500);
}

chrome.tabs.onCreated.addListener((tab) => {
  upsertTabMeta(tab, false);
});

chrome.tabs.onActivated.addListener(scheduleCapture);

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url && lastCapturedUrls.get(tabId) !== changeInfo.url) {
    lastCapturedUrls.delete(tabId);
  }
  if (changeInfo.url || changeInfo.title || changeInfo.status === 'complete') {
    upsertTabMeta(tab, true);
  }
  if (changeInfo.status === 'complete' && tab.active && lastCapturedUrls.get(tabId) !== tab.url) {
    scheduleCapture();
  }
});

chrome.runtime.onInstalled.addListener(() => {
  seedAndPruneArtifacts();
  scheduleCapture();
});

chrome.runtime.onStartup.addListener(() => {
  seedAndPruneArtifacts();
  scheduleCapture();
});

// Record copy events from content scripts into a rolling local clipboard history
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'RECORD_CLIPBOARD') {
    const text = String(message.text || '').trim();
    if (!text || looksLikeSecret(text)) {
      sendResponse({ ok: false, skipped: true });
      return false;
    }

    enqueueMutation(async () => {
      const { clipboard_history: history = [] } = await chrome.storage.local.get(['clipboard_history']);
      const filtered = history.filter((item) => item && item.text !== text);
      filtered.unshift({
        text,
        sourceTitle: String(message.sourceTitle || 'Web Page'),
        copiedAt: Date.now()
      });
      if (filtered.length > MAX_CLIPBOARD_HISTORY) {
        filtered.length = MAX_CLIPBOARD_HISTORY;
      }
      await chrome.storage.local.set({ clipboard_history: filtered });
    }).then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: false }));
    return true;
  }
  return false;
});

// Serialize closed-tab auction recording so bulk window closes never lose entries
chrome.tabs.onRemoved.addListener((tabId) => {
  lastCapturedUrls.delete(tabId);
  const screenshotKey = tabKey(tabId, 'screenshot');
  const titleKey = tabKey(tabId, 'title');
  const urlKey = tabKey(tabId, 'url');

  enqueueMutation(async () => {
    const result = await chrome.storage.local.get([screenshotKey, titleKey, urlKey, 'live_tab_meta', 'auctioned_tabs']);
    const liveMeta = { ...(result.live_tab_meta || {}) };
    const meta = liveMeta[String(tabId)];
    delete liveMeta[String(tabId)];

    const closedUrl = result[urlKey] || meta?.url || '';
    const closedTitle = result[titleKey] || meta?.title || 'Unknown Artifact';

    if (!isInternalUrl(closedUrl)) {
      const auctioned = [...(result.auctioned_tabs || [])];
      auctioned.push({
        id: tabId,
        title: closedTitle,
        url: closedUrl,
        closedAt: Date.now()
      });

      const keysToRemove = [];
      while (auctioned.length > MAX_AUCTIONED_TABS) {
        const removed = auctioned.shift();
        keysToRemove.push(
          tabKey(removed.id, 'screenshot'),
          tabKey(removed.id, 'title'),
          tabKey(removed.id, 'url')
        );
      }

      if (!result[screenshotKey]) {
        keysToRemove.push(titleKey, urlKey);
      }

      await chrome.storage.local.set({ auctioned_tabs: auctioned, live_tab_meta: liveMeta });
      if (keysToRemove.length > 0) {
        await chrome.storage.local.remove(keysToRemove);
      }
    } else {
      await chrome.storage.local.set({ live_tab_meta: liveMeta });
      await chrome.storage.local.remove([screenshotKey, titleKey, urlKey]);
    }
  });
});
