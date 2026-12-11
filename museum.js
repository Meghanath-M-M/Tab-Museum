document.addEventListener('DOMContentLoaded', async () => {
  const enterBtn = document.getElementById('enterBtn');
  const entrance = document.getElementById('entrance');
  const museum = document.getElementById('museum');
  const galleryContainer = document.querySelector('.gallery-container');
  const template = document.getElementById('artwork-template');
  
  const curator = new Curator();
  const curatorReady = curator.init();

  // Create custom antique artwork context menu
  const contextMenu = document.createElement('div');
  contextMenu.id = 'museum-context-menu';
  contextMenu.innerHTML = `
    <div class="menu-heading">ARTWORK OPTIONS</div>
    <button type="button" data-action="visit">↗ Visit Website</button>
    <button type="button" data-action="copy">◈ Copy URL</button>
    <button type="button" data-action="details">ⓘ View Details</button>
  `;
  document.body.appendChild(contextMenu);

  let activeContextExhibit = null;

  function hideContextMenu() {
    contextMenu.style.display = 'none';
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
      hideContextMenu();
    }
  });

  museum.addEventListener('scroll', hideContextMenu);

  contextMenu.addEventListener('click', async (event) => {
    const actionBtn = event.target.closest?.('button[data-action]');
    const action = actionBtn ? actionBtn.dataset.action : event.target.dataset?.action;
    if (!action) return;

    const tabId = Number(contextMenu.dataset.tabId);
    const url = contextMenu.dataset.url || '';
    const title = contextMenu.dataset.title || '';
    const targetExhibit = activeContextExhibit || { tabId, content: url, title };

    hideContextMenu();

    if (action === 'visit') {
      await navigateToTab(targetExhibit, { animate: false });
    } else if (action === 'copy') {
      try {
        await navigator.clipboard.writeText(url);
        alert('Artwork URL copied!');
      } catch (err) {
        console.error('Failed to copy artwork URL:', err);
        alert('Unable to copy URL to clipboard.');
      }
    } else if (action === 'details') {
      alert(
        'ARTWORK DETAILS\n\n' +
        'Title: ' + title +
        '\nURL: ' + url +
        '\nTab ID: ' + tabId
      );
    }
  });

  enterBtn.addEventListener('click', async () => {
    await curatorReady;
    entrance.classList.add('hidden');
    museum.classList.remove('hidden');
    
    const exhibitionRooms = [
      { name: "The Grand Entrance", exhibits: [] },
      { name: "Tabs You'll Never Read", exhibits: [] },
      { name: "Copy-Pasted Regrets", exhibits: [] },
      { name: "Sold at Auction (Closed Tabs)", exhibits: [] }
    ];
    
    // Room 1: The Grand Entrance
    exhibitionRooms[0].exhibits.push({
      type: 'Welcome',
      title: 'Welcome to the Museum of Tabs',
      content: 'welcome.jpg',
      medium: 'Digital AI Art, ' + new Date().getFullYear()
    });
    
    // Room 2: Fetch Tabs
    try {
      const tabs = await chrome.tabs.query({});
      tabs.forEach(tab => {
        const tabUrl = tab.url || tab.pendingUrl;
        // Ignore the museum itself and internal system tabs
        if (typeof tab.id === 'number' && tab.id >= 0 && tabUrl && !tabUrl.startsWith('chrome://') && !tabUrl.startsWith('chrome-extension://')) {
          exhibitionRooms[1].exhibits.push({
            type: 'Tab',
            tabId: tab.id,
            title: tab.title || 'Unknown Void',
            content: tabUrl,
            medium: 'Hyperlink on Chromium Canvas, ' + new Date().getFullYear()
          });
        }
      });
      // Shuffle tabs for artistic chaos
      exhibitionRooms[1].exhibits.sort(() => Math.random() - 0.5);
    } catch(err) {
      console.error('Error fetching tabs', err);
    }

    // Room 3: Fetch Clipboard
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        exhibitionRooms[2].exhibits.push({
          type: 'Clipboard',
          title: 'Untitled (Fragment)',
          content: text.trim(),
          medium: 'Digital Text on Ephemeral Storage, ' + new Date().getFullYear()
        });
      }
    } catch (err) {
      console.log('Clipboard access denied or empty', err);
    }

    // Room 4: Fetch Sold (Closed) Tabs
    try {
      const result = await chrome.storage.local.get(['auctioned_tabs']);
      if (result.auctioned_tabs && result.auctioned_tabs.length > 0) {
        result.auctioned_tabs.forEach(closedTab => {
          exhibitionRooms[3].exhibits.push({
            type: 'AuctionedTab',
            tabId: closedTab.id,
            closedAt: closedTab.closedAt,
            title: closedTab.title,
            content: closedTab.url,
            medium: 'Acquired by Private Collector, ' + new Date(closedTab.closedAt).toLocaleDateString()
          });
        });
        // Reverse to show most recently closed first
        exhibitionRooms[3].exhibits.reverse();
      } else {
        // ALWAYS show at least one sold item so the demo works instantly
        exhibitionRooms[3].exhibits.push({
          type: 'AuctionedTab',
          tabId: 'mock',
          title: 'The Lost Masterpiece',
          content: 'https://unknown.void',
          medium: 'Acquired by Private Collector, ' + new Date().toLocaleDateString()
        });
      }
    } catch (err) {
      console.error('Error fetching auctioned tabs', err);
    }

    renderExhibition(exhibitionRooms);
  });

  function isSafeNavigableUrl(rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'file:';
    } catch {
      return false;
    }
  }

  async function navigateToTab(exhibit, { animate = true } = {}) {
    if (!exhibit || typeof exhibit.tabId !== 'number' || exhibit.tabId < 0) return;

    try {
      // Verify the original Chrome tab still exists before starting exit transition
      const targetTab = await chrome.tabs.get(exhibit.tabId);

      if (animate && museum) {
        museum.classList.add('leaving-museum');
        await new Promise(resolve => setTimeout(resolve, 300));
      }

      // Focus (and restore if minimized) the window containing that tab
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

      // Activate the original tab instead of creating a new one
      await chrome.tabs.update(targetTab.id, { active: true });
    } catch (error) {
      console.error('Unable to open original tab:', error);
      alert('This artwork is no longer available.');
    } finally {
      if (museum) {
        museum.classList.remove('leaving-museum');
      }
    }
  }

  function renderExhibition(rooms) {
    let roomCount = 1;
    let isFirstRoom = true;

    for (const room of rooms) {
      if (room.exhibits.length === 0) continue; // Skip empty rooms

      if (!isFirstRoom) {
        // Inject a pillar between rooms
        const pillar = document.createElement('div');
        pillar.className = 'pillar';
        galleryContainer.appendChild(pillar);
      }
      isFirstRoom = false;

      // Group exhibits into DOM rooms (max 4 per room div for layout)
      let currentRoomDiv = null;
      
      room.exhibits.forEach((exhibit, index) => {
        if (index % 4 === 0) {
          currentRoomDiv = document.createElement('div');
          currentRoomDiv.className = 'room';
          // Only show the room name on the first div of that thematic room
          currentRoomDiv.setAttribute('data-room-name', index === 0 ? `Room ${roomCount}: ${room.name}` : `${room.name} (Cont.)`);
          galleryContainer.appendChild(currentRoomDiv);
        }

        // SPECIAL LOGIC FOR SOLD ITEMS (No frame, just the hanging sign)
        if (exhibit.type === 'AuctionedTab') {
          const soldContainer = document.createElement('div');
          soldContainer.className = 'artwork-frame'; // Keep for spacing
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
              alert('This lost artwork cannot be recovered.');
              return;
            }

            isReopening = true;
            try {
              // Open the saved website in a new tab
              await chrome.tabs.create({
                url: exhibit.content,
                active: true
              });

              // Remove reopened artwork from auction collection and clean up stored metadata
              const result = await chrome.storage.local.get(['auctioned_tabs']);
              const updatedTabs = (result.auctioned_tabs || []).filter(tab => {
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
          
          // Construct the photorealistic CSS sign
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
          
          // Clone just the placard to get the AI text
          const clone = template.content.cloneNode(true);
          const placard = clone.querySelector('.placard');
          
          const title = placard.querySelector('.title');
          const medium = placard.querySelector('.medium');
          const description = placard.querySelector('.description');
          const rarity = placard.querySelector('.rarity');
          const significance = placard.querySelector('.significance');
          
          title.textContent = "Exhibit: " + exhibit.title;
          medium.textContent = exhibit.medium;
          
          soldContainer.appendChild(placard);
          currentRoomDiv.appendChild(soldContainer);
          
          curator.getCuratorialAnalysis(exhibit.type, exhibit.content, exhibit.title).then(analysisObj => {
            description.style.opacity = '0';
            description.innerHTML = analysisObj.description;
            rarity.textContent = analysisObj.rarity;
            significance.textContent = analysisObj.significance;
            setTimeout(() => {
              description.style.transition = 'opacity 1s';
              description.style.opacity = '1';
            }, 50);
          });
          
          return; // Skip the rest of the loop for this exhibit
        }

        // NORMAL LOGIC FOR TABS, WELCOME, CLIPBOARD (Uses Gold Frame)
        const clone = template.content.cloneNode(true);
        const artworkFrame = clone.querySelector('.artwork-frame');
        const goldFrame = clone.querySelector('.gold-frame');
        const placard = clone.querySelector('.placard');
        const artContent = clone.querySelector('.art-content');
        const title = clone.querySelector('.title');
        const medium = clone.querySelector('.medium');
        const description = clone.querySelector('.description');
        const rarity = clone.querySelector('.rarity');
        const significance = clone.querySelector('.significance');

        // Populate basic info
        title.textContent = exhibit.type === 'Tab' ? "Exhibit: " + (exhibit.title.substring(0, 35) + (exhibit.title.length > 35 ? '...' : '')) : exhibit.title;
        medium.textContent = exhibit.medium;

        if (exhibit.type === 'Tab') {
          artworkFrame.classList.add('tab-exhibit', 'is-clickable');
          goldFrame.setAttribute('role', 'button');
          goldFrame.setAttribute('tabindex', '0');
          goldFrame.setAttribute('aria-label', `Switch to tab: ${exhibit.title}`);
          goldFrame.title = `Click to visit this tab: ${exhibit.title}`;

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

            contextMenu.style.display = 'block';

            const x = Math.max(10, Math.min(event.clientX, window.innerWidth - 230));
            const y = Math.max(10, Math.min(event.clientY, window.innerHeight - 180));

            contextMenu.style.left = x + 'px';
            contextMenu.style.top = y + 'px';

            contextMenu.dataset.tabId = String(exhibit.tabId);
            contextMenu.dataset.url = exhibit.content;
            contextMenu.dataset.title = exhibit.title;
            activeContextExhibit = exhibit;
          });

          const key = `screenshot_${exhibit.tabId}`;
          chrome.storage.local.get([key], (result) => {
            artContent.innerHTML = '';
            if (result[key]) {
              artContent.style.backgroundImage = `url(${result[key]})`;
            } else {
              artContent.style.backgroundImage = `url('missing.jpg')`;
            }
            artContent.style.backgroundSize = 'cover';
            artContent.style.backgroundPosition = 'center';
          });
        } else if (exhibit.type === 'Welcome') {
          artContent.innerHTML = '';
          artContent.style.backgroundImage = `url(${exhibit.content})`;
          artContent.style.backgroundSize = 'cover';
          artContent.style.backgroundPosition = 'center';
        } else if (exhibit.type === 'Clipboard') {
          // Render clipboard beautifully as minimalist typography
          artContent.innerHTML = '';
          artContent.style.backgroundColor = '#111';
          artContent.style.padding = '20px';
          
          const textSpan = document.createElement('span');
          textSpan.style.fontFamily = "'Playfair Display', serif";
          textSpan.style.fontSize = '18px';
          textSpan.style.color = '#d4af37'; // Gold text
          textSpan.style.lineHeight = '1.4';
          textSpan.style.fontStyle = 'italic';
          textSpan.style.textAlign = 'center';
          
          // Truncate to keep it looking artistic and mysterious
          let displayText = exhibit.content;
          if (displayText.length > 100) displayText = displayText.substring(0, 100) + '...';
          textSpan.textContent = `"${displayText}"`;
          
          artContent.appendChild(textSpan);
        }

        currentRoomDiv.appendChild(clone);

        // Fetch AI description and scores asynchronously
        curator.getCuratorialAnalysis(exhibit.type, exhibit.content, exhibit.title).then(analysisObj => {
          description.style.opacity = '0';
          description.innerHTML = analysisObj.description;
          rarity.textContent = analysisObj.rarity;
          significance.textContent = analysisObj.significance;
          setTimeout(() => {
            description.style.transition = 'opacity 1s';
            description.style.opacity = '1';
          }, 50);
        });
      });
      
      roomCount++;
    }
    
    if (rooms.every(r => r.exhibits.length === 0)) {
      galleryContainer.innerHTML = '<div style="margin:auto; text-align:center; font-family:Playfair Display; font-size: 2em; color: #888;">The museum is entirely empty.<br>Your mind is remarkably clear.</div>';
    }
  }
});
