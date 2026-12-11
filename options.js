document.addEventListener('DOMContentLoaded', () => {
  const apiKeyInput = document.getElementById('apiKey');
  const statusEl = document.getElementById('status');

  // Load saved key from local storage (migrating legacy sync storage if present)
  chrome.storage.local.get(['geminiApiKey'], (localResult) => {
    if (localResult?.geminiApiKey) {
      apiKeyInput.value = localResult.geminiApiKey;
      return;
    }

    if (chrome.storage.sync) {
      chrome.storage.sync.get(['geminiApiKey'], (syncResult) => {
        if (syncResult?.geminiApiKey) {
          apiKeyInput.value = syncResult.geminiApiKey;
          chrome.storage.local.set({ geminiApiKey: syncResult.geminiApiKey }, () => {
            chrome.storage.sync.remove(['geminiApiKey']);
          });
        }
      });
    }
  });

  // Save key locally without syncing across devices
  document.getElementById('saveBtn').addEventListener('click', () => {
    const key = apiKeyInput.value.trim();
    chrome.storage.local.set({ geminiApiKey: key }, () => {
      if (chrome.storage.sync) {
        chrome.storage.sync.remove(['geminiApiKey']);
      }
      statusEl.textContent = key ? 'Settings saved locally.' : 'API key cleared.';
      setTimeout(() => {
        statusEl.textContent = '';
      }, 2000);
    });
  });
});
