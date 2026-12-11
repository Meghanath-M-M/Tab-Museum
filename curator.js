class Curator {
  constructor() {
    this.apiKey = null;
    this.aiOptIn = false;
    this.cache = {};
    this.maxCacheEntries = 150;
    this.activeRequests = 0;
    this.maxConcurrent = 2;
    this.requestQueue = [];
  }

  async init() {
    const localData = await chrome.storage.local.get(['geminiApiKey', 'aiOptIn', 'curator_cache']);
    this.apiKey = localData?.geminiApiKey || null;
    this.aiOptIn = Boolean(localData?.aiOptIn);
    this.cache = (localData?.curator_cache && typeof localData.curator_cache === 'object')
      ? { ...localData.curator_cache }
      : {};

    // Migrate legacy key from storage.sync to storage.local once if present
    if (!this.apiKey && chrome.storage.sync) {
      try {
        const syncData = await new Promise((resolve) => {
          chrome.storage.sync.get(['geminiApiKey'], (res) => resolve(res || {}));
        });
        if (syncData.geminiApiKey) {
          this.apiKey = syncData.geminiApiKey;
          await chrome.storage.local.set({ geminiApiKey: this.apiKey });
          chrome.storage.sync.remove(['geminiApiKey']);
        }
      } catch {
        // Ignore sync migration errors
      }
    }
  }

  hasApiKey() {
    return Boolean(this.apiKey);
  }

  isAiEnabled() {
    return Boolean(this.apiKey && this.aiOptIn);
  }

  async setAiOptIn(enabled) {
    this.aiOptIn = Boolean(enabled);
    await chrome.storage.local.set({ aiOptIn: this.aiOptIn });
  }

  sanitizeUrlForAI(rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      return `${parsed.origin}${parsed.pathname}`;
    } catch {
      return String(rawUrl || '').split('?')[0].split('#')[0];
    }
  }

  getCacheKey(itemType, itemContent, itemTitle = '') {
    const mode = this.isAiEnabled() ? 'ai' : 'local';
    if (itemType === 'Tab' || itemType === 'AuctionedTab') {
      return `${mode}:${itemType}:${this.sanitizeUrlForAI(itemContent)}`;
    }
    const snippet = String(itemContent || itemTitle).trim().slice(0, 80);
    return `${mode}:${itemType}:${snippet}`;
  }

  async saveCacheEntry(cacheKey, analysisObj) {
    this.cache[cacheKey] = {
      ...analysisObj,
      cachedAt: Date.now()
    };

    const keys = Object.keys(this.cache);
    if (keys.length > this.maxCacheEntries) {
      keys.sort((a, b) => (this.cache[a]?.cachedAt || 0) - (this.cache[b]?.cachedAt || 0));
      for (const oldKey of keys.slice(0, keys.length - this.maxCacheEntries)) {
        delete this.cache[oldKey];
      }
    }

    try {
      await chrome.storage.local.set({ curator_cache: this.cache });
    } catch {
      // Ignore non-fatal cache write errors
    }
  }

  enqueueApiCall(fn) {
    return new Promise((resolve, reject) => {
      this.requestQueue.push({ fn, resolve, reject });
      this.drainQueue();
    });
  }

  drainQueue() {
    while (this.activeRequests < this.maxConcurrent && this.requestQueue.length > 0) {
      const job = this.requestQueue.shift();
      this.activeRequests++;
      Promise.resolve()
        .then(job.fn)
        .then(job.resolve, job.reject)
        .finally(() => {
          setTimeout(() => {
            this.activeRequests--;
            this.drainQueue();
          }, 150);
        });
    }
  }

  async getCuratorialAnalysis(itemType, itemContent, itemTitle = '', metadata = {}) {
    const cacheKey = this.getCacheKey(itemType, itemContent, itemTitle);
    const cached = this.cache[cacheKey];
    if (cached && cached.description && cached.rarity && cached.significance) {
      return {
        description: cached.description,
        rarity: cached.rarity,
        significance: cached.significance
      };
    }

    if (this.isAiEnabled()) {
      try {
        const result = await this.enqueueApiCall(() => this.callGeminiAPI(itemType, itemContent, itemTitle));
        await this.saveCacheEntry(cacheKey, result);
        return result;
      } catch (e) {
        console.error('LLM failed, falling back to offline curator', e);
      }
    } else {
      await new Promise((r) => setTimeout(r, 280));
    }

    const mockResult = this.getMockAnalysis(itemType, itemContent, itemTitle, metadata);
    await this.saveCacheEntry(cacheKey, mockResult);
    return mockResult;
  }

  stripHtml(value) {
    return String(value).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  }

  sanitizeAnalysis(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Invalid curator payload shape');
    }

    const description = this.stripHtml(parsed.description || '');
    if (!description) {
      throw new Error('Missing curator description');
    }

    const rawRarity = this.stripHtml(parsed.rarity || '');
    const rawSignificance = this.stripHtml(parsed.significance || '');
    const scoreMatch = /(\d+)/.exec(rawRarity);
    const clampedScore = scoreMatch
      ? Math.max(1, Math.min(10, Number(scoreMatch[1])))
      : 1 + Math.floor(Math.random() * 10);

    return {
      description,
      rarity: `Artistic Value: ${clampedScore}/10`,
      significance: /^Significance:\s*.+$/i.test(rawSignificance)
        ? rawSignificance
        : `Significance: ${['Negligible', 'Tragic', 'Profound', 'Questionable', 'Derivative'][Math.floor(Math.random() * 5)]}`
    };
  }

  async callGeminiAPI(itemType, itemContent, itemTitle) {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';
    const sanitizedUrl = this.sanitizeUrlForAI(itemContent);

    let prompt = `You are a pretentious, overly academic, and slightly condescending art curator in a modern art museum.
You are curating an exhibition of a user's digital clutter.

Analyze this digital artifact with absurd reverence and tragedy.
Return a JSON object with exactly these three keys:
1. "description": A two-sentence pompous academic analysis of the item. Do NOT use quotes. Do NOT start with "This piece".
2. "rarity": A string formatted exactly as "Artistic Value: X/10" (where X is an integer from 1 to 10).
3. "significance": A string formatted exactly as "Significance: [1-3 pompous words]".

Item Type: ${itemType}
`;

    if (itemType === 'Tab') {
      prompt += `Tab Title: ${itemTitle}\nTab Path: ${sanitizedUrl}`;
    } else if (itemType === 'AuctionedTab') {
      prompt += `Tab Title: ${itemTitle}\nTab Path: ${sanitizedUrl}\nContext: This tab was closed by the user. It is now "Sold at Auction" to an anonymous buyer. Speak about its absence and how it was removed from public display.`;
    } else if (itemType === 'Welcome') {
      prompt += 'Entrance Art: The Grand Museum of Tabs Title Canvas.';
    } else {
      prompt += `Clipboard Text: ${String(itemContent || '').substring(0, 300)}`;
    }

    const payload = {
      contents: [{
        parts: [{ text: prompt }]
      }],
      generationConfig: {
        temperature: 0.9,
        responseMimeType: 'application/json'
      }
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': this.apiKey
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) throw new Error(`API Error (${response.status})`);

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof rawText !== 'string' || !rawText.trim()) {
      throw new Error('Empty curator response');
    }

    const stripped = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
    const firstBrace = stripped.indexOf('{');
    const lastBrace = stripped.lastIndexOf('}');
    const jsonStr = firstBrace !== -1 && lastBrace > firstBrace
      ? stripped.slice(firstBrace, lastBrace + 1)
      : stripped;

    return this.sanitizeAnalysis(JSON.parse(jsonStr));
  }

  hashString(input) {
    let hash = 0;
    const str = String(input || '');
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
    }
    return Math.abs(hash);
  }

  pickDeterministic(list, seed) {
    return list[seed % list.length];
  }

  getMockAnalysis(itemType, itemContent = '', itemTitle = '', metadata = {}) {
    const seed = this.hashString(`${itemType}:${itemContent}:${itemTitle}`);
    const boundedScore = (min, max) => min + (seed % (max - min + 1));

    if (itemType === 'Welcome') {
      return {
        description: 'An imposing threshold into the gallery of unclosed intentions. Visitors are invited to gaze upon their own fragmented attention with quiet dignity.',
        rarity: 'Artistic Value: 10/10',
        significance: 'Significance: Monumental'
      };
    }

    if (itemType === 'Clipboard') {
      return {
        description: this.pickDeterministic([
          'Torn from its native context and suspended briefly in volatile memory. An intimate confession of whatever the subject panicked to copy.',
          'Notice the raw urgency of temporary preservation. A digital breadcrumb dropped between two tabs that were never meant to meet.'
        ], seed),
        rarity: `Artistic Value: ${boundedScore(4, 8)}/10`,
        significance: 'Significance: Fleeting'
      };
    }

    if (itemType === 'AuctionedTab') {
      return {
        description: 'Removed from public exhibition in a moment of impulsive tab hygiene. Only its memory and an audacious gavel echo remain on the gallery wall.',
        rarity: `Artistic Value: ${boundedScore(6, 9)}/10`,
        significance: 'Significance: Irrecoverable'
      };
    }

    if (metadata?.isDuplicate) {
      return {
        description: 'Curators flag this work as a suspected forgery duplicating an exhibit already hanging down the hall. Neither copy was ever read to completion.',
        rarity: `Artistic Value: ${boundedScore(2, 5)}/10`,
        significance: 'Significance: Redundant'
      };
    }

    const haystack = `${itemContent} ${itemTitle}`.toLowerCase();

    const domainTemplates = [
      {
        pattern: /(youtube\.com|youtu\.be)/,
        theme: 'Moving Pictures, Unfinished',
        descriptions: [
          'Moving Pictures, Unfinished. A luminous monument to procrastination where forty-minute video essays await a tomorrow that never arrives.',
          'Moving Pictures, Unfinished. Paused at minute four to check something urgent, this tab now glows quietly as an altar to procrastination.'
        ],
        minScore: 2,
        maxScore: 6,
        significance: 'Significance: Catastrophic'
      },
      {
        pattern: /(stackoverflow\.com|stackexchange\.com)/,
        theme: 'A Cry for Help in Monospace',
        descriptions: [
          'A Cry for Help in Monospace. Preserved mid-debug, it captures the quiet desperation of copying an answer from 2014 out of pure ambition.',
          'A Cry for Help in Monospace. The subject closed neither the question nor their doubts, leaving this monument to ambition and stack traces.'
        ],
        minScore: 7,
        maxScore: 10,
        significance: 'Significance: Aspirational'
      },
      {
        pattern: /(docs\.google\.com|notion\.so)/,
        theme: 'Unfinished Manuscript',
        descriptions: [
          'Unfinished Manuscript. A blinking cursor once promised literary discipline, yet the work rests untouched in an eternal first draft of ambition.',
          'Unfinished Manuscript. Every blank paragraph whispers of lofty plans deferred indefinitely in favor of easier tabs.'
        ],
        minScore: 6,
        maxScore: 9,
        significance: 'Significance: Aspirational'
      },
      {
        pattern: /(github\.com|gitlab\.com|developer\.mozilla\.org|mdn|arxiv\.org|localhost)/,
        theme: 'Monument to Unshipped Ambition',
        descriptions: [
          'A haunting monument to raw ambition and unbuilt prototypes. The subject opened this documentation intending mastery, yet abandoned it mid-scroll.',
          'Observe the quiet heroism of scholarly ambition. Left open for future greatness, it serves primarily as emotional scaffolding.'
        ],
        minScore: 6,
        maxScore: 10,
        significance: 'Significance: Aspirational'
      },
      {
        pattern: /(reddit\.com|twitter\.com|x\.com|twitch\.tv|instagram\.com|tiktok\.com|discord\.com)/,
        theme: 'Cathedral of Procrastination',
        descriptions: [
          'An exquisite masterwork of recreational procrastination. Every pixel radiates tranquil denial in the face of an approaching deadline.',
          'Notice how effortlessly this piece hijacks executive function. A vibrant cathedral of procrastination disguised as a brief break.'
        ],
        minScore: 2,
        maxScore: 6,
        significance: 'Significance: Catastrophic'
      },
      {
        pattern: /(amazon\.|ebay\.|flipkart\.|etsy\.|shopify|\/cart|\/checkout)/,
        theme: 'Still Life of Late-Capitalist Desire',
        descriptions: [
          'A candid portrait of late-capitalist desire frozen before checkout. Neither purchased nor dismissed, it hovers eternally in wishful purgatory.',
          'The curator notes the palpable tension between budget and impulse. An unvarnished study in late-capitalist desire.'
        ],
        minScore: 3,
        maxScore: 7,
        significance: 'Significance: Materialistic'
      },
      {
        pattern: /(wikipedia\.org)/,
        theme: 'Rabbit Hole in Serif',
        descriptions: [
          'Rabbit Hole in Serif. What began as a three-second factual lookup spiraled into seventeen hyperlinks of pure unscheduled ambition.',
          'Rabbit Hole in Serif. A scholarly detour curated by midnight curiosity and left open solely out of fear of forgetting.'
        ],
        minScore: 6,
        maxScore: 9,
        significance: 'Significance: Encyclopedic'
      },
      {
        pattern: /(chatgpt\.com|claude\.ai|gemini\.google\.com|perplexity\.ai)/,
        theme: 'Outsourced Contemplation',
        descriptions: [
          'Outsourced Contemplation. A poignant dialogue between human uncertainty and silicon fluency, abandoned the instant an answer looked plausible.',
          'Outsourced Contemplation. The subject sought enlightenment, or at minimum a passable shortcut before noon.'
        ],
        minScore: 5,
        maxScore: 8,
        significance: 'Significance: Derivative'
      }
    ];

    for (const tpl of domainTemplates) {
      if (tpl.pattern.test(haystack)) {
        return {
          description: this.pickDeterministic(tpl.descriptions, seed),
          rarity: `Artistic Value: ${boundedScore(tpl.minScore, tpl.maxScore)}/10`,
          significance: tpl.significance
        };
      }
    }

    const genericDescriptions = [
      'A haunting exploration of intent versus execution. The subject opened this hoping to learn, yet it has lingered here, unseen, a digital ghost of ambition.',
      'Notice the stark utilitarianism. It speaks to the human condition\'s desperate need to hold onto fragmented information, fearing it might someday be useful.',
      'An exquisite example of late-capitalist procrastination. The sheer mundane nature of this artifact forces the viewer to confront their own mortality.',
      'A chaotic juxtaposition of fragmented thought. The curator finds this piece derivative, yet undeniably tragic in its abandonment.',
      'This artifact represents the ephemeral nature of focus. A monument to a fleeting hyperfixation, discarded as quickly as it was acquired.',
      'Observe the brazen disregard for context. We are left to wonder: was this a moment of genius, or merely a slip of the mechanical finger?',
      'An artifact suspended in a purgatory of \'read-it-later\'. The artist forces us to question if \'later\' is simply a euphemism for never.'
    ];

    return {
      description: this.pickDeterministic(genericDescriptions, seed),
      rarity: `Artistic Value: ${boundedScore(1, 10)}/10`,
      significance: this.pickDeterministic([
        'Significance: Negligible',
        'Significance: Tragic',
        'Significance: Profound',
        'Significance: Questionable',
        'Significance: Derivative'
      ], seed)
    };
  }
}
