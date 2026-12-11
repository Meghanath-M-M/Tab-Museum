(() => {
  function getCopiedText() {
    const active = document.activeElement;
    if (active && active.tagName === 'INPUT' && active.type === 'password') {
      return '';
    }

    const selection = window.getSelection()?.toString();
    if (selection && selection.trim()) {
      return selection.trim();
    }

    if (
      active &&
      (active.tagName === 'TEXTAREA' || (active.tagName === 'INPUT' && active.type !== 'password')) &&
      typeof active.selectionStart === 'number' &&
      typeof active.selectionEnd === 'number'
    ) {
      return active.value.slice(active.selectionStart, active.selectionEnd).trim();
    }

    return '';
  }

  function recordClipboardEvent() {
    const text = getCopiedText();
    if (!text || text.length > 2000) return;

    try {
      const result = chrome.runtime.sendMessage({
        type: 'RECORD_CLIPBOARD',
        text,
        sourceTitle: document.title || location.hostname || 'Web Page'
      });
      if (result && typeof result.catch === 'function') {
        result.catch(() => {});
      }
    } catch {
      // Ignore extension reload context invalidation
    }
  }

  document.addEventListener('copy', recordClipboardEvent, true);
  document.addEventListener('cut', recordClipboardEvent, true);
})();
