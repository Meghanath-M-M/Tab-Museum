(() => {
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

  function shuffleFisherYates(items) {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function truncateTitle(title, maxLen = 35) {
    const safeTitle = String(title || 'Unknown Void');
    return safeTitle.length > maxLen ? `${safeTitle.substring(0, maxLen)}...` : safeTitle;
  }

  function formatRelativeAge(timestamp, prefix = 'Acquired') {
    if (typeof timestamp !== 'number' || Number.isNaN(timestamp)) return '';
    const diffMs = Math.max(0, Date.now() - timestamp);
    const minutes = Math.floor(diffMs / 60000);
    if (minutes < 1) return `${prefix} just now`;
    if (minutes < 60) return `${prefix} ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${prefix} ${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${prefix} ${days} ${days === 1 ? 'day' : 'days'} ago`;
    const months = Math.floor(days / 30);
    if (months < 12) return `${prefix} ${months} ${months === 1 ? 'month' : 'months'} ago`;
    const years = Math.floor(months / 12);
    return `${prefix} ${years} ${years === 1 ? 'year' : 'years'} ago`;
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

  function isSafeNavigableUrl(rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'file:';
    } catch {
      return false;
    }
  }

  function getDomainHostname(rawUrl) {
    try {
      return new URL(rawUrl).hostname.replace(/^www\./i, '') || 'other';
    } catch {
      return 'other';
    }
  }

  function normalizeUrlForComparison(rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      const cleanPath = parsed.pathname.replace(/\/+$/, '') || '/';
      return `${parsed.origin}${cleanPath}`;
    } catch {
      return String(rawUrl || '').trim();
    }
  }

  class MuseumAudio {
    constructor() {
      this.enabled = false;
      this.ctx = null;
    }

    ensureContext() {
      if (!this.enabled) return null;
      const Ctx = typeof AudioContext !== 'undefined'
        ? AudioContext
        : (typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null);
      if (!Ctx) return null;
      if (!this.ctx) {
        this.ctx = new Ctx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled) {
        this.playTone(440, 0.18, 0.04, 'sine', 0);
        this.playTone(554.37, 0.22, 0.035, 'sine', 0.09);
      }
      return this.enabled;
    }

    playTone(freq, duration = 0.14, volume = 0.035, type = 'sine', delay = 0) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      try {
        const start = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration + 0.02);
      } catch {
        // Ignore audio errors in restricted environments
      }
    }

    playGavel() {
      this.playTone(190, 0.08, 0.06, 'triangle', 0);
      this.playTone(165, 0.1, 0.06, 'triangle', 0.12);
    }
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
    return lines.slice(0, 5);
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  async function exportExhibitAsPng({ title, medium, description, rarity, significance, screenshotUrl }) {
    const canvas = document.createElement('canvas');
    canvas.width = 560;
    canvas.height = 660;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    // Gallery wall backdrop
    ctx.fillStyle = '#140c08';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Gold frame
    const frameGrad = ctx.createLinearGradient(50, 36, 510, 380);
    frameGrad.addColorStop(0, '#a37b1d');
    frameGrad.addColorStop(0.5, '#e8c766');
    frameGrad.addColorStop(1, '#7e5a0e');
    ctx.fillStyle = frameGrad;
    ctx.fillRect(50, 36, 460, 340);

    // Matting
    ctx.fillStyle = '#fdfbf7';
    ctx.fillRect(80, 66, 400, 280);

    // Canvas backdrop
    ctx.fillStyle = '#090909';
    ctx.fillRect(108, 94, 344, 224);

    if (screenshotUrl) {
      try {
        const img = await loadImage(screenshotUrl);
        ctx.drawImage(img, 108, 94, 344, 224);
      } catch {
        // Leave clean dark canvas if image cannot decode
      }
    }

    // Brass placard
    const placardGrad = ctx.createLinearGradient(0, 404, 0, 624);
    placardGrad.addColorStop(0, '#d4af37');
    placardGrad.addColorStop(1, '#a67a1e');
    ctx.fillStyle = placardGrad;
    ctx.fillRect(75, 404, 410, 220);
    ctx.strokeStyle = '#5a4211';
    ctx.lineWidth = 3;
    ctx.strokeRect(75, 404, 410, 220);

    ctx.fillStyle = '#2d180b';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(truncateTitle(title, 42).toUpperCase(), 95, 434);

    ctx.fillStyle = '#4a2a18';
    ctx.font = 'italic 13px Georgia, serif';
    ctx.fillText(String(medium || ''), 95, 456);

    ctx.fillStyle = '#1a0f08';
    ctx.font = '14px Georgia, serif';
    const lines = wrapCanvasText(ctx, description || '', 370);
    lines.forEach((line, idx) => {
      ctx.fillText(line, 95, 486 + idx * 20);
    });

    ctx.fillStyle = '#3d2314';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.fillText(String(rarity || ''), 95, 606);
    const sigText = String(significance || '');
    const sigWidth = ctx.measureText(sigText).width;
    ctx.fillText(sigText, 465 - sigWidth, 606);

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    const safeName = String(title || 'exhibit')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 40) || 'exhibit';
    link.href = dataUrl;
    link.download = `museum-${safeName}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  globalThis.MuseumUtils = {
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
  };
})();
