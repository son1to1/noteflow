(() => {
  const PATTERNS_STORAGE_KEY = 'noteflow_patterns_v1';
  const recordedThisSession = new Set();

  function getHourBucket(date = new Date()) {
    const h = date.getHours();
    if (h >= 5 && h < 11) return 'morning';
    if (h >= 11 && h < 14) return 'noon';
    if (h >= 14 && h < 18) return 'afternoon';
    if (h >= 18 && h < 23) return 'evening';
    return 'night';
  }

  function getBucketLabel(bucket) {
    const labels = {
      morning: 'morgens',
      noon: 'mittags',
      afternoon: 'nachmittags',
      evening: 'abends',
      night: 'spät'
    };
    return labels[bucket] || '';
  }

  function makePatternKey(blockType, content) {
    return blockType + '::' + content.trim().toLowerCase();
  }

  function loadLocalPatterns() {
    try {
      const raw = localStorage.getItem(PATTERNS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  let patterns = loadLocalPatterns();

  function saveLocalPatterns() {
    localStorage.setItem(PATTERNS_STORAGE_KEY, JSON.stringify(patterns));
  }

  function setPatterns(remotePatterns) {
    const map = new Map();
    for (const p of patterns) map.set(p.pattern_key, p);
    for (const rp of remotePatterns || []) {
      const existing = map.get(rp.pattern_key);
      if (!existing || (rp.total_count || 0) >= (existing.total_count || 0)) {
        map.set(rp.pattern_key, rp);
      }
    }
    patterns = Array.from(map.values());
    saveLocalPatterns();
  }

  function recordEvent({ content, blockType, pageTitle, prevContent, blockId, force = false }) {
    const clean = (content || '').trim();
    if (clean.length < 3 || blockType === 'divider' || blockType === 'code') return null;

    const sessionSig = (blockId || '') + '::' + blockType + '::' + clean.toLowerCase();
    if (!force && recordedThisSession.has(sessionSig)) return null;
    recordedThisSession.add(sessionSig);

    const now = new Date();
    const bucket = getHourBucket(now);
    const weekday = String(now.getDay());
    const pTitle = (pageTitle || 'Unbenannt').trim();
    const prev = (prevContent || '').trim().toLowerCase();
    const key = makePatternKey(blockType, clean);

    let pat = patterns.find((p) => p.pattern_key === key);
    if (!pat) {
      pat = {
        id: 'pat_' + btoa(unescape(encodeURIComponent(key))).replace(/[^a-zA-Z0-9]/g, '').slice(0, 32),
        pattern_key: key,
        content: clean,
        block_type: blockType,
        hour_counts: {},
        weekday_counts: {},
        page_titles: {},
        prev_contents: {},
        total_count: 0,
        last_used_at: Date.now()
      };
      patterns.push(pat);
    }

    pat.content = clean;
    pat.total_count = (pat.total_count || 0) + 1;
    pat.last_used_at = Date.now();
    pat.hour_counts = pat.hour_counts || {};
    pat.hour_counts[bucket] = (pat.hour_counts[bucket] || 0) + 1;
    pat.weekday_counts = pat.weekday_counts || {};
    pat.weekday_counts[weekday] = (pat.weekday_counts[weekday] || 0) + 1;
    pat.page_titles = pat.page_titles || {};
    if (pTitle) pat.page_titles[pTitle] = (pat.page_titles[pTitle] || 0) + 1;
    pat.prev_contents = pat.prev_contents || {};
    if (prev && prev.length >= 2) {
      pat.prev_contents[prev] = (pat.prev_contents[prev] || 0) + 1;
    }

    if (patterns.length > 250) {
      patterns.sort((a, b) => (b.total_count * 10 + b.last_used_at / 1e10) - (a.total_count * 10 + a.last_used_at / 1e10));
      patterns = patterns.slice(0, 250);
    }

    saveLocalPatterns();
    return pat;
  }

  function learnFromWorkspace(pages) {
    if (patterns.length > 0) return [];
    const created = [];
    for (const page of pages || []) {
      const blocks = page.blocks || [];
      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i];
        const prev = i > 0 ? blocks[i - 1].content : '';
        const res = recordEvent({
          content: b.content,
          blockType: b.type,
          pageTitle: page.title,
          prevContent: prev,
          blockId: b.id
        });
        if (res) created.push(res);
      }
    }
    return created;
  }

  function scorePattern(pat, { bucket, weekday, pageTitle, prevContent }) {
    let score = Math.log2((pat.total_count || 1) + 1) * 2.2;
    const hourHits = (pat.hour_counts && pat.hour_counts[bucket]) || 0;
    const dayHits = (pat.weekday_counts && pat.weekday_counts[weekday]) || 0;
    const pageHits = (pat.page_titles && pageTitle && pat.page_titles[pageTitle]) || 0;
    const prevKey = (prevContent || '').trim().toLowerCase();
    const prevHits = (pat.prev_contents && prevKey && pat.prev_contents[prevKey]) || 0;

    if (hourHits > 0) score += Math.min(4.5, hourHits * 1.4);
    if (dayHits > 0) score += Math.min(3.5, dayHits * 1.2);
    if (pageHits > 0) score += Math.min(4.5, pageHits * 1.5);
    if (prevHits > 0) score += Math.min(8, prevHits * 3.0);

    const ageDays = (Date.now() - (pat.last_used_at || 0)) / (1000 * 60 * 60 * 24);
    if (ageDays < 7) score += 1.5;

    return { score, prevHits, hourHits };
  }

  function getRoutineSuggestions({ pageTitle, existingBlocks, prevContent, limit = 4 }) {
    const now = new Date();
    const bucket = getHourBucket(now);
    const weekday = String(now.getDay());
    const existingSet = new Set(
      (existingBlocks || []).map((b) => (b.content || '').trim().toLowerCase()).filter(Boolean)
    );

    const candidates = [];
    for (const pat of patterns) {
      const cleanLower = (pat.content || '').trim().toLowerCase();
      if (!cleanLower || existingSet.has(cleanLower)) continue;
      if ((pat.total_count || 0) < 1) continue;

      const { score, prevHits } = scorePattern(pat, { bucket, weekday, pageTitle, prevContent });
      candidates.push({ ...pat, score, isNextStep: prevHits > 0 });
    }

    candidates.sort((a, b) => b.score - a.score);
    const nextStep = candidates.find((c) => c.isNextStep) || null;
    const routines = candidates.filter((c) => !nextStep || c.pattern_key !== nextStep.pattern_key).slice(0, limit);

    return {
      bucketLabel: getBucketLabel(bucket),
      nextStep,
      routines
    };
  }

  function getAutocomplete(prefix, { pageTitle, blockType }) {
    const q = (prefix || '').trim().toLowerCase();
    if (q.length < 2) return null;

    const now = new Date();
    const bucket = getHourBucket(now);
    const weekday = String(now.getDay());

    let best = null;
    let bestScore = -1;

    for (const pat of patterns) {
      const cand = (pat.content || '').trim();
      const candLower = cand.toLowerCase();
      if (!candLower.startsWith(q) || candLower === q) continue;

      let { score } = scorePattern(pat, { bucket, weekday, pageTitle, prevContent: '' });
      if (pat.block_type === blockType) score += 2.0;

      if (score > bestScore) {
        bestScore = score;
        best = pat;
      }
    }

    return best;
  }

  window.NoteFlowLearner = {
    setPatterns,
    getPatterns: () => patterns,
    recordEvent,
    learnFromWorkspace,
    getRoutineSuggestions,
    getAutocomplete
  };
})();
