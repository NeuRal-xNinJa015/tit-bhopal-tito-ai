import { CROSS_LINGUAL_SYNONYMS, STOPWORDS } from './constants.js';

function tokenize(text) {
  const lower = String(text || '').toLowerCase();
  // Keep both Devanagari words and alphanumeric tokens (including ₹ amounts / 75% / 2026)
  const rawTokens = lower.match(/[\u0900-\u097F]+|[a-z0-9]+(?:[-_./%][a-z0-9]+)*/g) || [];
  const filtered = [];
  for (const tok of rawTokens) {
    if (tok.length <= 1 && !/^\d$/.test(tok)) continue;
    if (STOPWORDS.has(tok)) continue;
    filtered.push(tok);
    // Light English stemming for matching plural/verb forms
    if (/^[a-z]{4,}$/.test(tok)) {
      if (tok.endsWith('ies')) filtered.push(tok.slice(0, -3) + 'y');
      else if (tok.endsWith('ing') && tok.length > 5) filtered.push(tok.slice(0, -3));
      else if (tok.endsWith('es') && tok.length > 4) filtered.push(tok.slice(0, -2));
      else if (tok.endsWith('s') && tok.length > 3) filtered.push(tok.slice(0, -1));
    }
  }
  return filtered;
}

export function expandQueryTerms(query) {
  const baseTokens = tokenize(query);
  const lower = String(query || '').toLowerCase();
  const expanded = new Set(baseTokens);
  const addedSynonyms = [];

  for (const [key, synonyms] of Object.entries(CROSS_LINGUAL_SYNONYMS)) {
    const k = key.toLowerCase();
    const matched = k.includes(' ')
      ? lower.includes(k)
      : baseTokens.includes(k) || lower.includes(k);
    if (matched) {
      for (const syn of synonyms) {
        for (const t of tokenize(syn)) {
          if (!expanded.has(t)) {
            expanded.add(t);
            addedSynonyms.push(t);
          }
        }
      }
    }
  }

  return {
    baseTokens: [...new Set(baseTokens)],
    allTerms: [...expanded],
    addedSynonyms: [...new Set(addedSynonyms)].slice(0, 14),
  };
}

export function retrieveChunks({
  query,
  documents,
  predictedCategory = 'general',
  categoryForced = false,
  topK = 4,
  maxContextTokens = 1050,
}) {
  const allChunks = [];
  for (const doc of documents || []) {
    for (const ch of doc.chunks || []) {
      const hay = `${doc.title}\n${doc.category}\n${ch.heading}\n${ch.text}`;
      const tokens = tokenize(hay);
      allChunks.push({
        docId: doc.id,
        docTitle: doc.title,
        docType: doc.docType,
        docHash: doc.shortHash,
        docCategory: doc.category,
        department: doc.department,
        isSample: Boolean(doc.isSample),
        chunkId: ch.chunkId,
        heading: ch.heading,
        text: ch.text,
        tokensCount: ch.tokens || Math.ceil(ch.text.length / 4),
        hayTokens: tokens,
        tfMap: buildFreqMap(tokens),
        hayLower: hay.toLowerCase(),
      });
    }
  }

  if (allChunks.length === 0) {
    return { chunks: [], bestScore: 0, totalCandidates: 0, naiveTokens: 0, contextTokens: 0, expandedTerms: [] };
  }

  const naiveTokens = allChunks.reduce((sum, c) => sum + c.tokensCount, 0);
  const { baseTokens, allTerms, addedSynonyms } = expandQueryTerms(query);
  const N = allChunks.length;
  const avgLen = allChunks.reduce((s, c) => s + c.hayTokens.length, 0) / Math.max(N, 1);

  // Document frequency for BM25
  const df = {};
  for (const term of allTerms) {
    let count = 0;
    for (const ch of allChunks) {
      if (ch.tfMap.has(term)) count += 1;
    }
    df[term] = count;
  }

  const k1 = 1.4;
  const b = 0.68;
  const baseSet = new Set(baseTokens);

  const scored = allChunks.map((ch) => {
    let score = 0;
    const matchedTerms = [];
    const docLen = Math.max(ch.hayTokens.length, 1);

    for (const term of allTerms) {
      const tf = ch.tfMap.get(term) || 0;
      if (tf === 0) continue;
      const docFreq = df[term] || 0;
      const idf = Math.log((N - docFreq + 0.5) / (docFreq + 0.5) + 1);
      const bm25 = idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (docLen / avgLen))));
      // Original user query terms weigh higher than expanded synonyms
      const weight = baseSet.has(term) ? 1.35 : 0.9;
      score += bm25 * weight;
      matchedTerms.push(term);
    }

    // Substring boost for exact numbers, codes, emails, or headings
    const qLower = query.toLowerCase();
    for (const t of baseTokens) {
      if (t.length >= 3 && ch.heading.toLowerCase().includes(t)) {
        score += 1.1;
      }
    }
    if (qLower.includes('b.tech') && ch.hayLower.includes('b.tech')) score += 1.8;
    if (qLower.includes('bca') && ch.hayLower.includes('bca')) score += 1.8;
    if (qLower.includes('mca') && ch.hayLower.includes('mca')) score += 1.8;
    if (qLower.includes('mba') && ch.hayLower.includes('mba')) score += 1.8;

    // Category pre-filter boost (massive noise reduction!)
    if (predictedCategory && predictedCategory !== 'general') {
      if (ch.docCategory === predictedCategory) {
        score *= categoryForced ? 1.8 : 1.55;
      } else {
        score *= categoryForced ? 0.35 : 0.6;
      }
    }

    return {
      ...ch,
      score: Number(score.toFixed(3)),
      matchedTerms: [...new Set(matchedTerms)].slice(0, 6),
    };
  });

  scored.sort((a, b) => b.score - a.score);

  const selected = [];
  let contextTokens = 0;
  for (const ch of scored) {
    if (selected.length >= topK) break;
    if (ch.score <= 0.15) continue;
    if (selected.length > 0 && contextTokens + ch.tokensCount > maxContextTokens) continue;
    selected.push({
      ref: `C${selected.length + 1}`,
      docId: ch.docId,
      docTitle: ch.docTitle,
      docType: ch.docType,
      docHash: ch.docHash,
      docCategory: ch.docCategory,
      department: ch.department,
      isSample: ch.isSample,
      chunkId: ch.chunkId,
      heading: ch.heading,
      text: ch.text,
      tokens: ch.tokensCount,
      score: ch.score,
      matchedTerms: ch.matchedTerms,
    });
    contextTokens += ch.tokensCount;
  }

  return {
    chunks: selected,
    bestScore: selected[0]?.score || 0,
    totalCandidates: allChunks.length,
    naiveTokens,
    contextTokens,
    expandedTerms: addedSynonyms,
  };
}

function buildFreqMap(tokens) {
  const m = new Map();
  for (const t of tokens) {
    m.set(t, (m.get(t) || 0) + 1);
  }
  return m;
}
