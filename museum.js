document.addEventListener('DOMContentLoaded', () => {
  const {
    THIRTY_DAYS_MS,
    shuffleFisherYates,
    truncateTitle,
    formatRelativeAge,
    looksLikeSecret,
    isSafeNavigableUrl,
    getDomainHostname,
    normalizeUrlForComparison,
    MuseumAudio,
    exportExhibitAsPng
  } = globalThis.MuseumUtils;

  const enterBtn = document.getElementById('enterBtn');
  const entrance = document.getElementById('entrance');
  const museum = document.getElementById('museum');
  const galleryContainer = document.querySelector('.gallery-container');
  const template = document.getElementById('artwork-template');
  const aiOptInLabel = document.getElementById('aiOptInLabel');
  const aiOptInCheckbox = document.getElementById('aiOptInCheckbox');
  const aiStatusNote = document.getElementById('aiStatusNote');
  const groupByDomainBtn = document.getElementById('groupByDomainBtn');
  const audioToggleBtn = document.getElementById('audioToggleBtn');
  const refreshGalleryBtn = document.getElementById('refreshGalleryBtn');
  const settingsBtn = document.getElementById('settingsBtn');

  const curator = new Curator();
  const audio = new MuseumAudio();
  let groupByDomain = false;
  let toastTimeout = null;
  let activeContextExhibit = null;
  let lastFocusedTrigger = null;
  let lastModalTrigger = null;

  // In-theme toast notification (replaces alert())
  const toastEl = document.createElement('div');
  toastEl.className = 'museum-toast';
  toastEl.setAttribute('role', 'status');
  toastEl.setAttribute('aria-live', 'polite');
  document.body.appendChild(toastEl);

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('visible');
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      toastEl.classList.remove('visible');
    }, 2800);
  }

  // In-theme details plaque modal (replaces alert() details)
  const detailsModal = document.createElement('div');
  detailsModal.id = 'museum-details-modal';
  detailsModal.setAttribute('role', 'dialog');
  detailsModal.setAttribute('aria-modal', 'true');
  detailsModal.setAttribute('aria-labelledby', 'details-modal-title');
  detailsModal.innerHTML = `
    <div class="details-plaque">
      <h2 id="details-modal-title">Artwork Provenance</h2>
      <p><strong>Title:</strong> <span data-detail="title"></span></p>
      <p><strong>URL:</strong> <span data-detail="url"></span></p>
      <p><strong>Tab ID:</strong> <span data-detail="tabId"></span></p>
      <p data-detail-row="age"><strong>Age:</strong> <span data-detail="age"></span></p>
      <p data-detail-row="notes"><strong>Curator Notes:</strong> <span data-detail="notes"></span></p>
      <button type="button" class="details-close-btn">Close Plaque</button>
    </div>
  `;
  document.body.appendChild(detailsModal);

  const detailsCloseBtn = detailsModal.querySelector('.details-close-btn');

  function closeDetailsModal() {
    if (!detailsModal.classList.contains('open')) return;
    detailsModal.classList.remove('open');
    if (lastModalTrigger && typeof lastModalTrigger.focus === 'function') {
      lastModalTrigger.focus();
    }
    lastModalTrigger = null;
  }

  function showDetailsModal(exhibit, triggerEl) {
    lastModalTrigger = triggerEl || document.activeElement || null;
    detailsModal.querySelector('[data-detail="title"]').textContent = exhibit.title || 'Unknown Void';
    detailsModal.querySelector('[data-detail="url"]').textContent = exhibit.content || '';
    detailsModal.querySelector('[data-detail="tabId"]').textContent = String(exhibit.tabId);

    const ageRow = detailsModal.querySelector('[data-detail-row="age"]');
    const ageSpan = detailsModal.querySelector('[data-detail="age"]');
    if (exhibit.ageLabel) {
      ageSpan.textContent = exhibit.ageLabel;
      ageRow.style.display = 'block';
    } else {
      ageRow.style.display = 'none';
    }

    const notesRow = detailsModal.querySelector('[data-detail-row="notes"]');
    const notesSpan = detailsModal.querySelector('[data-detail="notes"]');
    const badges = [];
    if (exhibit.isDuplicate) badges.push('Suspected Forgery (Duplicate URL)');
    if (exhibit.isPermanentCollection) badges.push('Permanent Collection (Open > 30 days)');
    if (badges.length > 0) {
      notesSpan.textContent = badges.join(' · ');
      notesRow.style.display = 'block';
    } else {
      notesRow.style.display = 'none';
    }

    detailsModal.classList.add('open');
    if (typeof detailsCloseBtn?.focus === 'function') {
      detailsCloseBtn.focus();
    }
  }

  detailsCloseBtn.addEventListener('click', closeDetailsModal);
  detailsModal.addEventListener('click', (event) => {
    if (event.target === detailsModal) {
      closeDetailsModal();
    }
  });

  // Entrance AI opt-in initialization
  const curatorReady = curator.init().then(() => {
    if (curator.hasApiKey() && aiOptInLabel && aiOptInCheckbox) {
      aiOptInLabel.classList.remove('hidden');
      aiOptInCheckbox.checked = curator.isAiEnabled();
      if (aiStatusNote) {
        aiStatusNote.textContent = aiOptInCheckbox.checked
          ? 'Gemini AI Curator enabled for this exhibition.'
          : 'Gemini API key found. Opt in above to enable AI critiques, or continue with the offline curator.';
      }
      aiOptInCheckbox.addEventListener('change', async () => {
        await curator.setAiOptIn(aiOptInCheckbox.checked);
        if (aiStatusNote) {
          aiStatusNote.textContent = aiOptInCheckbox.checked
            ? 'Gemini AI Curator enabled for this exhibition.'
            : 'Using local domain-aware curator (no external API requests).';
        }
      });
    }
  });

  // Toolbar controls
  if (audioToggleBtn) {
    audioToggleBtn.addEventListener('click', () => {
      const enabled = audio.toggle();
      audioToggleBtn.textContent = enabled ? 'Audio: On' : 'Audio: Off';
      audioToggleBtn.setAttribute('aria-pressed', String(enabled));
    });
  }

  if (settingsBtn) {
    settingsBtn.addEventListener('click', () => {
      if (chrome.runtime?.openOptionsPage) {
        chrome.runtime.openOptionsPage();
      } else if (typeof window.open === 'function') {
        window.open('options.html', '_blank');
      }
    });
  }

  if (groupByDomainBtn) {
    groupByDomainBtn.addEventListener('click', async () => {
      groupByDomain = !groupByDomain;
      groupByDomainBtn.textContent = groupByDomain ? 'View: Domain Series' : 'View: Chaotic';
      groupByDomainBtn.setAttribute('aria-pressed', String(groupByDomain));
      hideContextMenu();
      await loadGallery();
    });
  }

  // Horizontal mouse-wheel and arrow-key scrolling for the gallery
  museum.addEventListener('wheel', (event) => {
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      event.preventDefault();
      museum.scrollLeft += event.deltaY;
    }
  }, { passive: false });

  // Custom antique artwork context menu
  const contextMenu = document.createElement('div');
  contextMenu.id = 'museum-context-menu';
  contextMenu.setAttribute('role', 'menu');
  contextMenu.setAttribute('aria-label', 'Artwork Options');
  contextMenu.innerHTML = `
    <div class="menu-heading">ARTWORK OPTIONS</div>
    <button type="button" role="menuitem" data-action="visit">↗ Visit Website</button>
    <button type="button" role="menuitem" data-action="copy">◈ Copy URL</button>
    <button type="button" role="menuitem" data-action="export">⤓ Save Framed Print</button>
    <button type="button" role="menuitem" data-action="details">ⓘ View Details</button>
  `;
  document.body.appendChild(contextMenu);

  function getMenuButtons() {
    return Array.from(contextMenu.querySelectorAll('button[data-action]') || []);
  }

  function isContextMenuOpen() {
    return contextMenu.style.display === 'block';
  }

  function hideContextMenu({ restoreFocus = false } = {}) {
    if (!isContextMenuOpen()) return;
    contextMenu.style.display = 'none';
    if (restoreFocus && lastFocusedTrigger && typeof lastFocusedTrigger.focus === 'function') {
      lastFocusedTrigger.focus();
    }
    lastFocusedTrigger = null;
  }

  function openContextMenu(exhibit, clientX, clientY, triggerEl) {
    lastFocusedTrigger = triggerEl || document.activeElement || null;
    activeContextExhibit = exhibit;

    let posX = clientX;
    let posY = clientY;
    if ((!posX && !posY) && triggerEl && typeof triggerEl.getBoundingClientRect === 'function') {
      const rect = triggerEl.getBoundingClientRect();
      posX = rect.left + rect.width / 2;
      posY = rect.top + rect.height / 2;
    }

    const x = Math.max(10, Math.min(posX, window.innerWidth - 230));
    const y = Math.max(10, Math.min(posY, window.innerHeight - 220));

    contextMenu.style.left = `${x}px`;
    contextMenu.style.top = `${y}px`;
    contextMenu.style.display = 'block';

    contextMenu.dataset.tabId = String(exhibit.tabId);
    contextMenu.dataset.url = exhibit.content;
    contextMenu.dataset.title = exhibit.title;

    const buttons = getMenuButtons();
    if (buttons.length > 0 && typeof buttons[0].focus === 'function') {
      buttons[0].focus();
    }
  }

  document.addEventListener('click', (event) => {
    if (!contextMenu.contains(event.target)) {
      hideContextMenu();
    }
  });

  document.addEventListener('contextmenu', (event) => {
    if (!event.target.closest?.('.artwork-frame.is-clickable')) {
      hideContextMenu();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (detailsModal.classList.contains('open')) {
        event.preventDefault();
        closeDetailsModal();
        return;
      }
      if (isContextMenuOpen()) {
        event.preventDefault();
        hideContextMenu({ restoreFocus: true });
        return;
      }
    }

    if (
      !isContextMenuOpen() &&
      !detailsModal.classList.contains('open') &&
      !museum.classList.contains('hidden') &&
      (event.key === 'ArrowRight' || event.key === 'ArrowLeft')
    ) {
      const tag = document.activeElement?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
        museum.scrollLeft += event.key === 'ArrowRight' ? 420 : -420;
      }
    }
  });

  contextMenu.addEventListener('keydown', (event) => {
    const buttons = getMenuButtons();
    if (buttons.length === 0) return;
    const currentIndex = buttons.indexOf(document.activeElement);

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      buttons[(currentIndex + 1) % buttons.length].focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      buttons[(currentIndex - 1 + buttons.length) % buttons.length].focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      buttons[0].focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      buttons[buttons.length - 1].focus();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      const delta = event.shiftKey ? -1 : 1;
      const base = currentIndex === -1 ? 0 : currentIndex;
      buttons[(base + delta + buttons.length) % buttons.length].focus();
    }
  });

  museum.addEventListener('scroll', () => hideContextMenu());

  contextMenu.addEventListener('click', async (event) => {
    const actionBtn = event.target.closest?.('button[data-action]');
    const action = actionBtn ? actionBtn.dataset.action : event.target.dataset?.action;
    if (!action) return;

    const tabId = Number(contextMenu.dataset.tabId);
    const url = contextMenu.dataset.url || '';
    const title = contextMenu.dataset.title || '';
    const targetExhibit = activeContextExhibit || { tabId, content: url, title };
    const restoreFocusTarget = lastFocusedTrigger;

    hideContextMenu({ restoreFocus: action === 'copy' || action === 'export' });

    if (action === 'visit') {
      await navigateToTab(targetExhibit, { animate: false });
    } else if (action === 'copy') {
      try {
        await navigator.clipboard.writeText(url);
        showToast('Artwork URL copied to clipboard.');
      } catch (err) {
        console.error('Failed to copy artwork URL:', err);
        showToast('Unable to copy URL to clipboard.');
      }
    } else if (action === 'export') {
      try {
        const key = `screenshot_${targetExhibit.tabId}`;
        const stored = await chrome.storage.local.get([key]);
        const analysis = targetExhibit.analysis || {
          description: '',
          rarity: '',
          significance: ''
        };
        await exportExhibitAsPng({
          title: targetExhibit.title,
          medium: targetExhibit.medium,
          description: analysis.description,
          rarity: analysis.rarity,
          significance: analysis.significance,
          screenshotUrl: stored[key] || 'missing.jpg'
        });
        showToast('Framed print downloaded.');
      } catch (err) {
        console.error('Export failed:', err);
        showToast('Unable to export framed print.');
      }
    } else if (action === 'details') {
      showDetailsModal(targetExhibit, restoreFocusTarget);
    }
  });

  async function navigateToTab(exhibit, { animate = true } = {}) {
    if (!exhibit || typeof exhibit.tabId !== 'number' || exhibit.tabId < 0) return;

    try {
      const targetTab = await chrome.tabs.get(exhibit.tabId);
      audio.playTone(587.33, 0.16, 0.035);

      if (animate && museum) {
        museum.classList.add('leaving-museum');
        await new Promise((resolve) => setTimeout(resolve, 300));
      }

      if (chrome.windows && targetTab.windowId !== undefined && targetTab.windowId !== chrome.windows.WINDOW_ID_NONE) {
        try {
          const targetWindow = await chrome.windows.get(targetTab.windowId);
          if (targetWindow.state === 'minimized') {
            await chrome.windows.update(targetTab.windowId, { state: 'normal', focused: true });
          } else {
            await chrome.windows.update(targetTab.windowId, { focused: true });
          }
        } catch (winErr) {
          console.warn('Unable to focus tab window:', winErr);
        }
      }

      await chrome.tabs.update(targetTab.id, { active: true });
    } catch (error) {
      console.error('Unable to open original tab:', error);
      showToast('This artwork is no longer available.');
    } finally {
      if (museum) {
        museum.classList.remove('leaving-museum');
      }
    }
  }

  async function buildRooms() {
    const rooms = [
      {
        name: 'The Grand Entrance',
        exhibits: [{
          type: 'Welcome',
          title: 'Welcome to the Museum of Tabs',
          content: 'welcome.jpg',
          medium: `Digital AI Art, ${new Date().getFullYear()}`
        }]
      }
    ];

    const storageData = await chrome.storage.local.get(['live_tab_meta', 'clipboard_history', 'auctioned_tabs']);
    const liveMeta = storageData.live_tab_meta || {};

    // Open tabs
    const tabExhibits = [];
    try {
      const tabs = await chrome.tabs.query({});
      const urlCounts = new Map();

      const validTabs = tabs.filter((tab) => {
        const tabUrl = tab.url || tab.pendingUrl;
        return (
          typeof tab.id === 'number' &&
          tab.id >= 0 &&
          tabUrl &&
          !tabUrl.startsWith('chrome://') &&
          !tabUrl.startsWith('chrome-extension://') &&
          !tabUrl.startsWith('devtools://')
        );
      });

      for (const tab of validTabs) {
        const norm = normalizeUrlForComparison(tab.url || tab.pendingUrl);
        urlCounts.set(norm, (urlCounts.get(norm) || 0) + 1);
      }

      const seenUrls = new Set();
      for (const tab of validTabs) {
        const tabUrl = tab.url || tab.pendingUrl;
        const norm = normalizeUrlForComparison(tabUrl);
        const isDuplicate = (urlCounts.get(norm) || 0) > 1 && seenUrls.has(norm);
        seenUrls.add(norm);

        const createdAt = liveMeta[String(tab.id)]?.createdAt || tab.lastAccessed;
        const ageLabel = formatRelativeAge(createdAt, 'Acquired');
        const isPermanentCollection = typeof createdAt === 'number' && (Date.now() - createdAt) > THIRTY_DAYS_MS;

        tabExhibits.push({
          type: 'Tab',
          tabId: tab.id,
          title: tab.title || 'Unknown Void',
          content: tabUrl,
          domain: getDomainHostname(tabUrl),
          ageLabel,
          isDuplicate,
          isPermanentCollection,
          medium: ageLabel
            ? `${ageLabel} · Chromium Canvas`
            : `Hyperlink on Chromium Canvas, ${new Date().getFullYear()}`
        });
      }
    } catch (err) {
      console.error('Error fetching tabs', err);
    }

    if (groupByDomain && tabExhibits.length > 0) {
      const byDomain = new Map();
      for (const ex of tabExhibits) {
        if (!byDomain.has(ex.domain)) byDomain.set(ex.domain, []);
        byDomain.get(ex.domain).push(ex);
      }

      const singles = [];
      for (const [domain, list] of byDomain.entries()) {
        if (list.length >= 2) {
          rooms.push({ name: `Series: ${domain}`, exhibits: list });
        } else {
          singles.push(...list);
        }
      }
      if (singles.length > 0) {
        rooms.push({ name: "Tabs You'll Never Read", exhibits: shuffleFisherYates(singles) });
      }
    } else {
      rooms.push({ name: "Tabs You'll Never Read", exhibits: shuffleFisherYates(tabExhibits) });
    }

    // Clipboard history + live current clipboard (filtered for secrets)
    const clipboardExhibits = [];
    const seenClipboard = new Set();

    try {
      const liveText = (await navigator.clipboard.readText()).trim();
      if (liveText && !looksLikeSecret(liveText)) {
        seenClipboard.add(liveText);
        clipboardExhibits.push({
          type: 'Clipboard',
          title: 'Current Fragment',
          content: liveText,
          medium: `Digital Text on Active Clipboard, ${new Date().getFullYear()}`
        });
      }
    } catch (err) {
      console.log('Clipboard access denied or empty', err);
    }

    for (const entry of storageData.clipboard_history || []) {
      if (!entry?.text || seenClipboard.has(entry.text) || looksLikeSecret(entry.text)) continue;
      seenClipboard.add(entry.text);
      const copiedAgo = formatRelativeAge(entry.copiedAt, 'Copied');
      clipboardExhibits.push({
        type: 'Clipboard',
        title: entry.sourceTitle ? `From ${truncateTitle(entry.sourceTitle, 24)}` : 'Untitled (Fragment)',
        content: entry.text,
        medium: copiedAgo ? `${copiedAgo} · Ephemeral Storage` : `Digital Text on Ephemeral Storage, ${new Date().getFullYear()}`
      });
    }

    rooms.push({ name: 'Copy-Pasted Regrets', exhibits: clipboardExhibits });

    // Sold (closed) tabs
    const soldExhibits = [];
    if (storageData.auctioned_tabs && storageData.auctioned_tabs.length > 0) {
      storageData.auctioned_tabs.forEach((closedTab) => {
        const soldAgo = formatRelativeAge(closedTab.closedAt, 'Sold');
        const dateLabel = new Date(closedTab.closedAt).toLocaleDateString();
        soldExhibits.push({
          type: 'AuctionedTab',
          tabId: closedTab.id,
          closedAt: closedTab.closedAt,
          title: closedTab.title || 'Unknown Artifact',
          content: closedTab.url,
          medium: soldAgo ? `${soldAgo} · Acquired ${dateLabel}` : `Acquired by Private Collector, ${dateLabel}`
        });
      });
      soldExhibits.reverse();
    } else {
      soldExhibits.push({
        type: 'AuctionedTab',
        tabId: 'mock',
        title: 'The Lost Masterpiece',
        content: 'https://unknown.void',
        medium: `Sold moments ago · Acquired by Private Collector, ${new Date().toLocaleDateString()}`
      });
    }
    rooms.push({ name: 'Sold at Auction (Closed Tabs)', exhibits: soldExhibits });

    return rooms;
  }

  function createPlacard(exhibit, displayTitle, existingPlacard = null) {
    const placard = existingPlacard || template.content.cloneNode(true).querySelector('.placard');
    const badgesEl = placard.querySelector('.exhibit-badges');
    if (badgesEl) {
      badgesEl.innerHTML = '';
      if (exhibit.isDuplicate) {
        const badge = document.createElement('span');
        badge.className = 'exhibit-badge forgery';
        badge.textContent = 'Suspected Forgery';
        badgesEl.appendChild(badge);
      }
      if (exhibit.isPermanentCollection) {
        const badge = document.createElement('span');
        badge.className = 'exhibit-badge permanent';
        badge.textContent = 'Permanent Collection';
        badgesEl.appendChild(badge);
      }
    }

    placard.querySelector('.title').textContent = displayTitle;
    placard.querySelector('.medium').textContent = exhibit.medium;

    const description = placard.querySelector('.description');
    const rarity = placard.querySelector('.rarity');
    const significance = placard.querySelector('.significance');

    curator.getCuratorialAnalysis(exhibit.type, exhibit.content, exhibit.title, {
      isDuplicate: exhibit.isDuplicate,
      isPermanentCollection: exhibit.isPermanentCollection
    }).then((analysisObj) => {
      exhibit.analysis = analysisObj;
      description.style.opacity = '0';
      description.textContent = analysisObj.description;
      rarity.textContent = analysisObj.rarity;
      significance.textContent = analysisObj.significance;
      setTimeout(() => {
        description.style.transition = 'opacity 0.7s';
        description.style.opacity = '1';
      }, 40);
    });

    return placard;
  }

  function renderSoldArtwork(exhibit, currentRoomDiv) {
    const soldContainer = document.createElement('div');
    soldContainer.className = 'artwork-frame sold-exhibit';
    soldContainer.style.alignItems = 'center';
    soldContainer.style.justifyContent = 'center';
    soldContainer.style.cursor = 'pointer';
    soldContainer.style.transition = 'opacity 0.4s ease';
    soldContainer.title = 'Click to reopen this lost artwork';
    soldContainer.setAttribute('role', 'button');
    soldContainer.setAttribute('tabindex', '0');
    soldContainer.setAttribute('aria-label', `Reopen closed tab: ${exhibit.title}`);

    let isReopening = false;
    const reopenSoldArtwork = async () => {
      if (isReopening) return;
      if (!exhibit.content || exhibit.content === 'https://unknown.void' || !isSafeNavigableUrl(exhibit.content)) {
        showToast('This lost artwork cannot be recovered.');
        return;
      }

      isReopening = true;
      audio.playGavel();
      try {
        await chrome.tabs.create({ url: exhibit.content, active: true });

        const result = await chrome.storage.local.get(['auctioned_tabs']);
        const updatedTabs = (result.auctioned_tabs || []).filter((tab) => {
          if (exhibit.closedAt !== undefined && tab.closedAt !== undefined) {
            return !(tab.id === exhibit.tabId && tab.closedAt === exhibit.closedAt);
          }
          return tab.id !== exhibit.tabId;
        });

        await chrome.storage.local.set({ auctioned_tabs: updatedTabs });
        if (typeof exhibit.tabId === 'number') {
          await chrome.storage.local.remove([
            `screenshot_${exhibit.tabId}`,
            `title_${exhibit.tabId}`,
            `url_${exhibit.tabId}`
          ]);
        }

        soldContainer.style.opacity = '0';
        soldContainer.style.pointerEvents = 'none';
      } catch (error) {
        isReopening = false;
        console.error('Reopening failed:', error);
        showToast('Unable to reopen this tab.');
      }
    };

    soldContainer.addEventListener('click', () => {
      if (window.getSelection()?.toString()) return;
      reopenSoldArtwork();
    });

    soldContainer.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        reopenSoldArtwork();
      }
    });

    const signWrapper = document.createElement('div');
    signWrapper.className = 'hanging-sold-sign';

    const nail = document.createElement('div');
    nail.className = 'nail';

    const stringLeft = document.createElement('div');
    stringLeft.className = 'string left';

    const stringRight = document.createElement('div');
    stringRight.className = 'string right';

    const board = document.createElement('div');
    board.className = 'sign-board';
    board.textContent = 'SOLD';

    signWrapper.appendChild(nail);
    signWrapper.appendChild(stringLeft);
    signWrapper.appendChild(stringRight);
    signWrapper.appendChild(board);
    soldContainer.appendChild(signWrapper);

    const placard = createPlacard(exhibit, `Exhibit: ${truncateTitle(exhibit.title)}`);
    soldContainer.appendChild(placard);
    currentRoomDiv.appendChild(soldContainer);
  }

  function renderArtwork(exhibit, currentRoomDiv) {
    const clone = template.content.cloneNode(true);
    const artworkFrame = clone.querySelector('.artwork-frame');
    const goldFrame = clone.querySelector('.gold-frame');
    const placard = clone.querySelector('.placard');
    const artContent = clone.querySelector('.art-content');

    const displayTitle = exhibit.type === 'Tab'
      ? `Exhibit: ${truncateTitle(exhibit.title)}`
      : exhibit.title;
    createPlacard(exhibit, displayTitle, placard);

    if (exhibit.type === 'Tab') {
      artworkFrame.classList.add('tab-exhibit', 'is-clickable');
      goldFrame.setAttribute('role', 'button');
      goldFrame.setAttribute('tabindex', '0');
      goldFrame.setAttribute('aria-label', `Switch to tab: ${exhibit.title}`);
      goldFrame.title = `Click to visit this tab: ${exhibit.title}`;

      goldFrame.addEventListener('mouseenter', () => {
        audio.playTone(523.25, 0.08, 0.015);
      });

      goldFrame.addEventListener('click', () => {
        hideContextMenu();
        navigateToTab(exhibit);
      });

      placard.addEventListener('click', () => {
        if (window.getSelection()?.toString()) return;
        hideContextMenu();
        navigateToTab(exhibit);
      });

      goldFrame.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          hideContextMenu();
          navigateToTab(exhibit);
        }
      });

      artworkFrame.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        event.stopPropagation();
        openContextMenu(exhibit, event.clientX, event.clientY, goldFrame);
      });

      const key = `screenshot_${exhibit.tabId}`;
      chrome.storage.local.get([key], (result) => {
        artContent.innerHTML = '';
        artContent.style.backgroundImage = result[key] ? `url(${result[key]})` : "url('missing.jpg')";
        artContent.style.backgroundSize = 'cover';
        artContent.style.backgroundPosition = 'center';
      });
    } else if (exhibit.type === 'Welcome') {
      artContent.innerHTML = '';
      artContent.style.backgroundImage = `url(${exhibit.content})`;
      artContent.style.backgroundSize = 'cover';
      artContent.style.backgroundPosition = 'center';
    } else if (exhibit.type === 'Clipboard') {
      artContent.innerHTML = '';
      artContent.style.backgroundColor = '#111';
      artContent.style.padding = '20px';

      const textSpan = document.createElement('span');
      textSpan.style.fontFamily = "'Playfair Display', serif";
      textSpan.style.fontSize = '18px';
      textSpan.style.color = '#d4af37';
      textSpan.style.lineHeight = '1.4';
      textSpan.style.fontStyle = 'italic';
      textSpan.style.textAlign = 'center';

      let displayText = exhibit.content;
      if (displayText.length > 100) displayText = `${displayText.substring(0, 100)}...`;
      textSpan.textContent = `"${displayText}"`;

      artContent.appendChild(textSpan);
    }

    currentRoomDiv.appendChild(clone);
  }

  function renderRoom(room, roomCount, isFirstRoom) {
    if (!isFirstRoom) {
      const pillar = document.createElement('div');
      pillar.className = 'pillar';
      galleryContainer.appendChild(pillar);
    }

    let currentRoomDiv = null;
    room.exhibits.forEach((exhibit, index) => {
      if (index % 4 === 0) {
        currentRoomDiv = document.createElement('div');
        currentRoomDiv.className = 'room';
        currentRoomDiv.setAttribute(
          'data-room-name',
          index === 0 ? `Room ${roomCount}: ${room.name}` : `${room.name} (Cont.)`
        );
        galleryContainer.appendChild(currentRoomDiv);
      }

      if (exhibit.type === 'AuctionedTab') {
        renderSoldArtwork(exhibit, currentRoomDiv);
      } else {
        renderArtwork(exhibit, currentRoomDiv);
      }
    });
  }

  function renderExhibition(rooms) {
    galleryContainer.innerHTML = '';
    let roomCount = 1;
    let isFirstRoom = true;

    for (const room of rooms) {
      if (room.exhibits.length === 0) continue;
      renderRoom(room, roomCount, isFirstRoom);
      isFirstRoom = false;
      roomCount++;
    }

    if (rooms.every((r) => r.exhibits.length === 0)) {
      galleryContainer.innerHTML = '<div class="empty-gallery">Gallery temporarily closed due to lack of regret.</div>';
    }
  }

  async function loadGallery() {
    await curatorReady;
    const rooms = await buildRooms();
    renderExhibition(rooms);
  }

  enterBtn.addEventListener('click', async () => {
    entrance.classList.add('hidden');
    museum.classList.remove('hidden');
    await loadGallery();
  });

  if (refreshGalleryBtn) {
    refreshGalleryBtn.addEventListener('click', async () => {
      hideContextMenu();
      audio.playTone(392, 0.12, 0.03);
      await loadGallery();
    });
  }
});
