import QRCode from 'qrcode';
import {
  CATEGORIES,
  CATEGORY_MAP,
  DOC_TYPES,
  HINDI_ROMAN_MARKERS,
} from '../../server/services/constants.js';
import { SEED_DOCUMENTS, SEED_VERSION, INSTITUTION } from '../../server/services/seedData.js';
import { runPreflightTriage } from '../../server/services/classifier.js';
import { retrieveChunks, expandQueryTerms } from '../../server/services/retriever.js';

const KB_KEY = 'chalkdesk_static_kb_v2';
const LOGS_KEY = 'chalkdesk_static_logs_v1';
const BYOK_KEY = 'chalkdesk_byok_groq_key';

function fastHash(str) {
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}

function estimateTokens(text) {
  const s = String(text || '').trim();
  if (!s) return 0;
  const devCount = (s.match(/[\u0900-\u097F]/g) || []).length;
  const asciiPart = s.replace(/[\u0900-\u097F]+/g, ' ');
  return Math.max(1, Math.ceil(asciiPart.length / 4 + devCount * 0.65));
}

function detectLanguageSimple(text) {
  const s = String(text || '');
  if ((s.match(/[\u0900-\u097F]/g) || []).length >= 2) return 'hi';
  const words = s.toLowerCase().match(/[a-z]+/g) || [];
  let hits = 0;
  for (const w of words) if (HINDI_ROMAN_MARKERS.has(w)) hits += 1;
  return hits >= 2 ? 'hinglish' : 'en';
}

function inferCategory(text, title = '') {
  const hay = `${title} ${title} ${text}`.toLowerCase();
  let best = { id: 'general', score: 0 };
  for (const cat of CATEGORIES) {
    let score = 0;
    for (const kw of cat.keywords) {
      if (hay.includes(kw.toLowerCase())) score += kw.includes(' ') ? 3 : 1.5;
    }
    if (score > best.score) best = { id: cat.id, score };
  }
  return best.id;
}

function extractEntities(text) {
  const s = String(text || '');
  const uniq = (arr, limit = 8) => [...new Set(arr.map((x) => x.trim()).filter(Boolean))].slice(0, limit);
  return {
    emails: uniq(s.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || []),
    amounts: uniq(s.match(/(?:₹|Rs\.?|INR)\s?[\d,]+(?:\.\d{1,2})?/gi) || []),
    dates: uniq(
      s.match(/\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\s+\d{4})?\b/gi) || []
    ),
    phones: uniq(s.match(/(?:\+91[-\s]?)?\b[6-9]\d{9}\b|\+91-\d{2,4}-\d{4}-\d{4}/g) || []),
    times: uniq(s.match(/\b\d{1,2}:\d{2}\s?(?:AM|PM|am|pm)\b/g) || []),
    headings: [],
  };
}

function chunkText(rawText, maxChars = 680) {
  const cleaned = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  const lines = cleaned.split('\n');
  const sections = [];
  let heading = 'Overview';
  let buf = [];
  const flush = () => {
    const t = buf.join('\n').trim();
    if (t) sections.push({ heading, text: t });
    buf = [];
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^#{1,3}\s+/.test(trimmed)) {
      flush();
      heading = trimmed.replace(/^#{1,3}\s+/, '').trim();
    } else {
      buf.push(line);
    }
  }
  flush();

  const chunks = [];
  let idx = 1;
  for (const sec of sections) {
    if (sec.text.length <= maxChars) {
      chunks.push({
        chunkId: `ch_${idx}`,
        heading: sec.heading,
        text: sec.text,
        tokens: estimateTokens(`${sec.heading}\n${sec.text}`),
      });
      idx += 1;
    } else {
      let start = 0;
      while (start < sec.text.length) {
        const slice = sec.text.slice(start, start + maxChars).trim();
        if (slice) {
          chunks.push({
            chunkId: `ch_${idx}`,
            heading: sec.heading,
            text: slice,
            tokens: estimateTokens(`${sec.heading}\n${slice}`),
          });
          idx += 1;
        }
        start += maxChars - 80;
      }
    }
  }
  return chunks;
}

function buildDocRecord({
  title,
  docType = 'auto',
  category = 'auto',
  department = 'Administration',
  sourceName = 'manual.md',
  sourceFormat = 'md',
  extractionMethod = 'browser-parser',
  rawText,
  isSample = false,
  tags = [],
}) {
  const cleaned = String(rawText || '').replace(/\r\n/g, '\n').trim();
  const cat = category && category !== 'auto' ? category : inferCategory(cleaned, title);
  const chunks = chunkText(cleaned);
  const shortHash = fastHash(cleaned);
  return {
    id: `doc_${fastHash(`${title}|${sourceName}|${shortHash}`)}`,
    title: String(title || sourceName).trim(),
    docType: docType && docType !== 'auto' ? docType : 'Campus Guide',
    category: cat,
    department: String(department || 'TIT Bhopal').trim(),
    sourceName,
    sourceFormat,
    extractionMethod,
    language: detectLanguageSimple(cleaned),
    contentHash: shortHash,
    shortHash,
    rawText: cleaned,
    preview: cleaned.slice(0, 320),
    chunks,
    chunkCount: chunks.length,
    estimatedTokens: chunks.reduce((s, c) => s + c.tokens, 0),
    entities: extractEntities(cleaned),
    tags,
    isSample,
    createdAt: new Date().toISOString(),
  };
}

function buildSeedKB() {
  return {
    seedVersion: SEED_VERSION,
    updatedAt: new Date().toISOString(),
    documents: SEED_DOCUMENTS.map((seed) =>
      buildDocRecord({
        title: seed.title,
        docType: seed.docType,
        category: seed.category,
        department: seed.department,
        sourceName: seed.sourceName,
        sourceFormat: seed.sourceFormat,
        extractionMethod: 'bundled-tit-seed',
        rawText: seed.content,
        isSample: true,
        tags: seed.tags || [],
      })
    ),
  };
}

function loadKB() {
  try {
    const raw = localStorage.getItem(KB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.seedVersion === SEED_VERSION && Array.isArray(parsed.documents)) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  const fresh = buildSeedKB();
  saveKB(fresh);
  return fresh;
}

function saveKB(kb) {
  kb.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(KB_KEY, JSON.stringify(kb));
  } catch {
    // ignore quota errors
  }
  return kb;
}

function loadLogs() {
  try {
    const raw = localStorage.getItem(LOGS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLogs(logs) {
  try {
    localStorage.setItem(LOGS_KEY, JSON.stringify(logs.slice(0, 200)));
  } catch {
    // ignore
  }
}

function appendLog(entry) {
  const logs = loadLogs();
  const item = {
    id: `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  logs.unshift(item);
  saveLogs(logs);
  return item;
}

function summarizeDoc(d) {
  return {
    id: d.id,
    title: d.title,
    docType: d.docType,
    category: d.category,
    department: d.department,
    sourceName: d.sourceName,
    sourceFormat: d.sourceFormat,
    extractionMethod: d.extractionMethod,
    language: d.language,
    shortHash: d.shortHash,
    preview: d.preview,
    chunkCount: d.chunkCount,
    estimatedTokens: d.estimatedTokens,
    entities: d.entities,
    tags: d.tags,
    isSample: Boolean(d.isSample),
    createdAt: d.createdAt,
  };
}

function computeMetrics() {
  const kb = loadKB();
  const logs = loadLogs();
  const totalChunks = kb.documents.reduce((s, d) => s + (d.chunkCount || 0), 0);
  const kbTokens = kb.documents.reduce((s, d) => s + (d.estimatedTokens || 0), 0);

  let apiCallsMade = 0;
  let apiCallsAvoided = 0;
  let promptTokensUsed = 0;
  let completionTokensUsed = 0;
  let naiveTokensBaseline = 0;
  let latencySum = 0;
  let up = 0;
  let down = 0;
  const byCategory = {};
  const byLanguage = { en: 0, hi: 0, hinglish: 0 };
  const byRoute = {};

  for (const e of logs) {
    byCategory[e.category || 'general'] = (byCategory[e.category || 'general'] || 0) + 1;
    const lang = e.language || 'en';
    byLanguage[lang] = (byLanguage[lang] || 0) + 1;
    byRoute[e.route || 'UNKNOWN'] = (byRoute[e.route || 'UNKNOWN'] || 0) + 1;
    if (e.apiCalled) apiCallsMade += 1;
    else apiCallsAvoided += 1;
    promptTokensUsed += e.promptTokens || 0;
    completionTokensUsed += e.completionTokens || 0;
    naiveTokensBaseline += e.naiveTokens || kbTokens || 1500;
    latencySum += e.latencyMs || 0;
    if (e.feedback === 'up') up += 1;
    if (e.feedback === 'down') down += 1;
  }

  const totalQueries = logs.length;
  const tokensSaved = Math.max(0, naiveTokensBaseline - promptTokensUsed);
  return {
    documentsCount: kb.documents.length,
    chunksCount: totalChunks,
    kbTokens,
    totalQueries,
    apiCallsMade,
    apiCallsAvoided,
    avoidedPct: totalQueries ? Math.round((apiCallsAvoided / totalQueries) * 100) : 0,
    promptTokensUsed,
    completionTokensUsed,
    totalTokensUsed: promptTokensUsed + completionTokensUsed,
    naiveTokensBaseline,
    tokensSaved,
    savingsPct: naiveTokensBaseline ? Math.round((tokensSaved / naiveTokensBaseline) * 100) : 0,
    avgLatencyMs: totalQueries ? Math.round(latencySum / totalQueries) : 0,
    byCategory,
    byLanguage,
    byRoute,
    feedback: {
      up,
      down,
      total: up + down,
      pct: up + down ? Math.round((up / (up + down)) * 100) : null,
    },
  };
}

function smartExtractiveAnswer({ query, chunks, language, studentName }) {
  const { allTerms } = expandQueryTerms(query);
  const scoredLines = [];
  const seen = new Set();

  for (const ch of chunks) {
    const rawLines = ch.text
      .split('\n')
      .map((l) => l.replace(/^[-*•]\s*/, '').replace(/^#+\s*/, '').trim())
      .filter((l) => l.length > 10 && !l.startsWith('Note:') && !l.startsWith('Demo dataset'));

    for (const line of rawLines) {
      const key = line.toLowerCase().slice(0, 60);
      if (seen.has(key)) continue;
      seen.add(key);

      const lower = line.toLowerCase();
      let score = ch.score * 0.25;
      for (const term of allTerms) {
        if (term.length >= 2 && lower.includes(term)) score += term.length >= 5 ? 2.2 : 1.2;
      }
      if (/₹|am|pm|%|@|window|room|route/i.test(line)) score += 0.4;
      scoredLines.push({ line, ref: ch.ref, score, heading: ch.heading });
    }
  }

  scoredLines.sort((a, b) => b.score - a.score);
  const topLines = scoredLines.slice(0, 5);

  const lead =
    language === 'hi'
      ? `${studentName}, TIT भोपाल दस्तावेज़ों के अनुसार सटीक जानकारी नीचे दी गई है:`
      : language === 'hinglish'
        ? `${studentName}, TIT Bhopal docs se exact matching points yahan hain:`
        : `Here are the exact matching facts from TIT Bhopal docs for ${studentName}:`;

  if (topLines.length === 0) {
    return `${lead}\n- ${chunks[0].heading}: ${chunks[0].text.slice(0, 220)} [${chunks[0].ref}]`;
  }

  const bullets = topLines.map((item) => `- ${item.line} [${item.ref}]`);
  return `${lead}\n${bullets.join('\n')}`;
}

export function getSavedByokKey() {
  try {
    return localStorage.getItem(BYOK_KEY) || '';
  } catch {
    return '';
  }
}

export function setSavedByokKey(val) {
  try {
    if (val && val.trim()) localStorage.setItem(BYOK_KEY, val.trim());
    else localStorage.removeItem(BYOK_KEY);
  } catch {
    // ignore
  }
}

export const FOLLOW_UPS = {
  fees: {
    en: ['Late fine after deadline?', 'Installment option details?', 'Refund policy rules?'],
    hi: ['देरी पर जुर्माना कितना?', 'किस्त विकल्प नियम?', 'फीस रिफंड नीति?'],
    hinglish: ['Late fine kitna hai?', 'Installment rule kya hai?', 'Refund policy batao?'],
  },
  exams: {
    en: ['Minimum attendance rule?', 'CGPA to percentage formula?', 'ATKT & revaluation fee?'],
    hi: ['न्यूनतम उपस्थिति नियम?', 'CGPA प्रतिशत फॉर्मूला?', 'ATKT व रीवैल्यूएशन फीस?'],
    hinglish: ['Attendance rule kya hai?', 'CGPA percentage formula?', 'Backlog / ATKT fee?'],
  },
  hostel: {
    en: ['Wednesday & Sunday mess special?', 'Boys & Girls curfew times?', 'How to apply outpass?'],
    hi: ['बुधवार और रविवार का मेनू?', 'कर्फ्यू समय क्या है?', 'आउटपास कैसे लें?'],
    hinglish: ['Wed / Sun special menu?', 'Hostel curfew timing?', 'Outpass process kya hai?'],
  },
  scholarships: {
    en: ['MMVY Medhavi eligibility?', 'MP Post-Matric income cap?', 'Scholarship documents list?'],
    hi: ['MMVY मेधावी पात्रता?', 'MP पोस्ट-मैट्रिक आय सीमा?', 'ज़रूरी दस्तावेज़ सूची?'],
    hinglish: ['MMVY eligibility kya hai?', 'Post-Matric income limit?', 'Kaunse documents chahiye?'],
  },
  general: {
    en: ['Bhopal bus routes & timings?', 'Placement eligibility & packages?', 'Uniform days & campus timings?'],
    hi: ['भोपाल बस रूट टाइमिंग?', 'प्लेसमेंट नियम व पैकेज?', 'यूनिफॉर्म और टाइमिंग?'],
    hinglish: ['Bus routes & timing?', 'Placement companies & package?', 'Uniform days kab hai?'],
  },
};

export const clientEngine = {
  health: async () => ({
    ok: true,
    brand: 'chalkdesk',
    mascot: 'Tito',
    staticMode: true,
    institution: INSTITUTION,
    seedVersion: SEED_VERSION,
    groqConfigured: Boolean(getSavedByokKey()),
    models: {
      fast: 'qwen/qwen3.8-27b',
      pro: 'openai/gpt-oss-120b',
      vision: 'browser-text',
    },
    categories: CATEGORIES.map(({ id, label, labelHi, labelHg, office, email }) => ({
      id,
      label,
      labelHi,
      labelHg,
      office,
      email,
    })),
    docTypes: DOC_TYPES,
    documentsCount: loadKB().documents.length,
  }),

  listDocs: async () => {
    const kb = loadKB();
    return { documents: kb.documents.map(summarizeDoc), updatedAt: kb.updatedAt };
  },

  getDoc: async (id) => {
    const doc = loadKB().documents.find((d) => d.id === id);
    if (!doc) throw new Error('Document not found.');
    return { document: doc };
  },

  uploadDoc: async (formData) => {
    const file = formData.get('file');
    if (!file) throw new Error('Please choose a file.');
    const name = file.name || 'upload.txt';
    const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : 'txt';
    if (['pdf', 'docx', 'xlsx', 'xls', 'png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
      throw new Error(
        `GitHub Pages static mode parses TXT, MD, CSV, TSV, JSON, HTML & XML directly in-browser. Paste "${name}" content in Structured Builder, or run the local Node server for PDF/DOCX/XLSX/OCR.`
      );
    }
    const rawText = await file.text();
    if (!rawText || rawText.trim().length < 10) throw new Error('File appears empty.');
    const kb = loadKB();
    const doc = buildDocRecord({
      title: formData.get('title') || name.replace(/\.[^.]+$/, ''),
      category: formData.get('category') || 'auto',
      docType: formData.get('docType') || 'auto',
      department: formData.get('department') || 'Browser Upload',
      sourceName: name,
      sourceFormat: ext,
      extractionMethod: 'browser-text-reader',
      rawText,
      isSample: false,
      tags: String(formData.get('tags') || 'uploaded').split(',').map((t) => t.trim()).filter(Boolean),
    });
    const dup = kb.documents.find((d) => d.contentHash === doc.contentHash);
    if (dup) return { duplicate: true, document: summarizeDoc(dup) };
    kb.documents.unshift(doc);
    saveKB(kb);
    return { duplicate: false, document: doc, summary: summarizeDoc(doc) };
  },

  addManualDoc: async ({ title, docType, category, department, content, fields, tags }) => {
    let composed = String(content || '').trim();
    const cleanFields = Array.isArray(fields)
      ? fields.filter((f) => f && String(f.key || '').trim() && String(f.value || '').trim())
      : [];
    if (cleanFields.length > 0) {
      const kv = cleanFields.map((f) => `- ${f.key}: ${f.value}`).join('\n');
      composed = composed ? `${composed}\n\n## Structured Fields\n${kv}` : `## Structured Fields\n${kv}`;
    }
    if (composed.length < 10) throw new Error('Add at least 10 characters of text or structured rows.');
    const kb = loadKB();
    const doc = buildDocRecord({
      title: title || 'Campus Entry',
      docType: docType || 'auto',
      category: category || 'auto',
      department: department || 'TIT Bhopal',
      sourceName: `${(title || 'entry').toLowerCase().replace(/[^a-z0-9]+/g, '_')}.md`,
      sourceFormat: 'md',
      extractionMethod: 'browser-builder',
      rawText: composed,
      isSample: false,
      tags: Array.isArray(tags) ? tags : String(tags || 'manual').split(',').map((t) => t.trim()).filter(Boolean),
    });
    const dup = kb.documents.find((d) => d.contentHash === doc.contentHash);
    if (dup) return { duplicate: true, document: summarizeDoc(dup) };
    kb.documents.unshift(doc);
    saveKB(kb);
    return { duplicate: false, document: doc, summary: summarizeDoc(doc) };
  },

  updateDoc: async (id, patch) => {
    const kb = loadKB();
    const idx = kb.documents.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error('Document not found.');
    const cur = kb.documents[idx];
    const next = {
      ...cur,
      title: patch.title?.trim() || cur.title,
      category: CATEGORY_MAP[patch.category] ? patch.category : cur.category,
      department: patch.department?.trim() || cur.department,
      tags: typeof patch.tags === 'string'
        ? patch.tags.split(',').map((t) => t.trim()).filter(Boolean)
        : cur.tags,
    };
    kb.documents[idx] = next;
    saveKB(kb);
    return { ok: true, document: next, summary: summarizeDoc(next) };
  },

  deleteDoc: async (id) => {
    const kb = loadKB();
    kb.documents = kb.documents.filter((d) => d.id !== id);
    saveKB(kb);
    return { ok: true, remaining: kb.documents.length };
  },

  resetSampleDocs: async () => {
    const fresh = buildSeedKB();
    saveKB(fresh);
    return { ok: true, documents: fresh.documents.map(summarizeDoc) };
  },

  simulateTriage: async ({ message = '', studentName = 'Student', preferredLanguage = 'auto', category = 'auto' }) => {
    const kb = loadKB();
    const triage = runPreflightTriage({
      message,
      studentName,
      preferredLanguage,
      forcedCategory: category,
    });
    let retrieval = { chunks: [], bestScore: 0, totalCandidates: 0, naiveTokens: 0, contextTokens: 0, expandedTerms: [] };
    if (triage.action === 'retrieve_and_answer') {
      retrieval = retrieveChunks({
        query: triage.cleanedQuery,
        documents: kb.documents,
        predictedCategory: triage.category,
        categoryForced: category !== 'auto',
        topK: 4,
        maxContextTokens: 1050,
      });
    } else {
      retrieval.naiveTokens = kb.documents.reduce((s, d) => s + (d.estimatedTokens || 0), 0);
    }
    const savingsPct = retrieval.naiveTokens > 0
      ? Math.max(0, Math.round(((retrieval.naiveTokens - retrieval.contextTokens) / retrieval.naiveTokens) * 100))
      : 100;
    return {
      triage,
      retrieval: {
        ...retrieval,
        estimatedSavingsPct: savingsPct,
        chunks: retrieval.chunks.map((c) => ({
          ref: c.ref,
          docTitle: c.docTitle,
          docCategory: c.docCategory,
          docHash: c.docHash,
          heading: c.heading,
          score: c.score,
          tokens: c.tokens,
          matchedTerms: c.matchedTerms,
          preview: c.text.slice(0, 180),
        })),
      },
    };
  },

  sendChat: async (payload, { signal } = {}) => {
    const t0 = Date.now();
    const {
      message = '',
      studentName = 'Student',
      rollNo = '',
      preferredLanguage = 'auto',
      category = 'auto',
      preferredTier = 'auto',
      strictDocMode = true,
      history = [],
    } = payload || {};

    const kb = loadKB();
    const naiveTokens = Math.max(1200, kb.documents.reduce((s, d) => s + (d.estimatedTokens || 0), 0));
    const triage = runPreflightTriage({
      message,
      studentName,
      preferredLanguage,
      forcedCategory: category,
    });

    if (triage.action !== 'retrieve_and_answer') {
      const latencyMs = Date.now() - t0;
      const entry = appendLog({
        studentName,
        rollNo,
        query: message.slice(0, 220),
        category: triage.category,
        language: triage.language,
        route: triage.route,
        model: 'browser-guardrail',
        apiCalled: false,
        promptTokens: 0,
        completionTokens: 0,
        naiveTokens,
        confidence: triage.categoryMeta?.confidence || 0,
        latencyMs,
        reason: triage.reason,
      });
      return {
        id: entry.id,
        answer: triage.reply,
        category: triage.category,
        language: triage.language,
        route: triage.route,
        model: 'browser-guardrail',
        apiCalled: false,
        confidence: triage.categoryMeta?.confidence || 0,
        citations: [],
        followUps: [],
        suggestedCategories: triage.suggestedCategories || [],
        suggestedQueries: triage.suggestedQueries || [],
        metrics: { promptTokens: 0, completionTokens: 0, naiveTokens, tokensSaved: naiveTokens, savingsPct: 100, latencyMs },
        trace: {
          triageAction: triage.action,
          triageReason: triage.reason,
          langSource: triage.langInfo?.source,
          pipelineStep: triage.action === 'block' || triage.action === 'clarify' ? 'fallback' : 'guard',
        },
      };
    }

    const retrieval = retrieveChunks({
      query: triage.cleanedQuery,
      documents: kb.documents,
      predictedCategory: triage.category,
      categoryForced: category !== 'auto',
      topK: 4,
      maxContextTokens: 1050,
    });

    if (retrieval.chunks.length === 0 || retrieval.bestScore < 1.1) {
      const cat = CATEGORY_MAP[triage.category] || CATEGORY_MAP.general;
      const reply = `${studentName.split(' ')[0]}, uploaded TIT Bhopal docs mein exact answer nahi mila.\n- Direct desk: ${cat.office} (${cat.email}).`;
      const latencyMs = Date.now() - t0;
      const entry = appendLog({
        studentName,
        rollNo,
        query: triage.cleanedQuery.slice(0, 220),
        category: triage.category,
        language: triage.language,
        route: 'OUT-OF-DOCS',
        model: 'browser-bm25',
        apiCalled: false,
        promptTokens: 0,
        completionTokens: 0,
        naiveTokens,
        confidence: 0.2,
        latencyMs,
      });
      return {
        id: entry.id,
        answer: reply,
        category: triage.category,
        language: triage.language,
        route: 'OUT-OF-DOCS',
        model: 'browser-bm25',
        apiCalled: false,
        confidence: 0.2,
        citations: [],
        followUps: (FOLLOW_UPS[triage.category] || FOLLOW_UPS.general)[triage.language] || FOLLOW_UPS.general.en,
        escalationOffice: cat,
        metrics: { promptTokens: 0, completionTokens: 0, naiveTokens, tokensSaved: naiveTokens, savingsPct: 100, latencyMs },
        trace: { pipelineStep: 'fallback', triageReason: 'Below relevance threshold.' },
      };
    }

    const citations = retrieval.chunks.map((c) => ({
      ref: c.ref,
      docId: c.docId,
      docTitle: c.docTitle,
      docType: c.docType,
      docCategory: c.docCategory,
      docHash: c.docHash,
      heading: c.heading,
      score: c.score,
      tokens: c.tokens,
      matchedTerms: c.matchedTerms,
      excerpt: c.text.slice(0, 320),
      isSample: c.isSample,
    }));

    const userKey = getSavedByokKey();
    let answer = '';
    let route = 'EXTRACTIVE-FALLBACK';
    let model = 'browser-bm25-extractive';
    let promptTokens = 0;
    let completionTokens = 0;
    let apiCalled = false;
    let fallbackReason = null;

    if (userKey) {
      const targetModel = preferredTier === 'pro' || (preferredTier === 'auto' && triage.complexity === 'complex')
        ? 'openai/gpt-oss-120b'
        : 'qwen/qwen3.8-27b';
      const ctx = retrieval.chunks.map((c) => `[${c.ref}] ${c.docTitle} — ${c.heading}\n${c.text}`).join('\n\n');
      const sys = `You are Tito, friendly AI mascot for Technocrats Institute of Technology (TIT), Bhopal helping ${studentName}. Language: ${triage.language}. ${strictDocMode ? 'Use ONLY facts from [C#] docs.' : ''} Answer concisely in 1 sentence + bullets with [C#] citations.`;
      try {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${userKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: targetModel,
            temperature: 0.15,
            max_tokens: targetModel.includes('gpt-oss') ? 900 : 320,
            ...(targetModel.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}),
            messages: [
              { role: 'system', content: sys },
              {
                role: 'user',
                content: `${history.slice(-2).map((h) => `${h.role}: ${h.content.slice(0, 120)}`).join('\n')}\nDOCS:\n${ctx}\nQ: ${triage.cleanedQuery}`,
              },
            ],
          }),
          signal,
        });
        if (!res.ok) throw new Error(`Groq HTTP ${res.status}`);
        const data = await res.json();
        answer = data?.choices?.[0]?.message?.content?.trim() || '';
        if (answer) {
          route = targetModel.includes('120b') ? 'PRO-120B' : 'FAST-QWEN';
          model = targetModel;
          promptTokens = data?.usage?.prompt_tokens || estimateTokens(ctx);
          completionTokens = data?.usage?.completion_tokens || estimateTokens(answer);
          apiCalled = true;
        }
      } catch (err) {
        if (err.name === 'AbortError') throw err;
        fallbackReason = `${err.message} — served grounded TIT extract.`;
      }
    }

    if (!answer) {
      answer = smartExtractiveAnswer({
        query: triage.cleanedQuery,
        chunks: retrieval.chunks,
        language: triage.language,
        studentName: studentName.split(' ')[0] || 'Student',
      });
      if (!userKey) {
        fallbackReason = 'Static GitHub Pages mode: grounded instant answers from TIT docs (0 tokens). Add your own Groq key in Guardrails for live AI prose.';
      }
    }

    const latencyMs = Date.now() - t0;
    const tokensSaved = Math.max(0, naiveTokens - promptTokens);
    const savingsPct = Math.round((tokensSaved / naiveTokens) * 100);
    const confidence = Number(Math.min(0.96, 0.5 + Math.min(retrieval.bestScore, 10) * 0.045).toFixed(2));

    const entry = appendLog({
      studentName,
      rollNo,
      query: triage.cleanedQuery.slice(0, 220),
      category: triage.category,
      language: triage.language,
      route,
      model,
      apiCalled,
      promptTokens,
      completionTokens,
      naiveTokens,
      confidence,
      latencyMs,
      reason: fallbackReason || `${triage.reason} · ${citations.length} chunks cited.`,
    });

    const fPack = FOLLOW_UPS[triage.category] || FOLLOW_UPS.general;
    return {
      id: entry.id,
      answer,
      category: triage.category,
      language: triage.language,
      route,
      model,
      apiCalled,
      confidence,
      citations,
      followUps: fPack[triage.language] || fPack.en,
      suggestedCategories: [],
      escalationOffice: confidence < 0.65 ? CATEGORY_MAP[triage.category] || CATEGORY_MAP.general : null,
      metrics: { promptTokens, completionTokens, naiveTokens, tokensSaved, savingsPct, latencyMs },
      trace: {
        triageAction: 'grounded_answer',
        triageReason: triage.reason,
        langSource: triage.langInfo?.source,
        categorySource: triage.categoryMeta?.source,
        expandedTerms: retrieval.expandedTerms,
        totalChunksScanned: retrieval.totalCandidates,
        fallbackReason,
        pipelineStep: apiCalled ? 'synthesis' : 'retrieve',
      },
    };
  },

  sendFeedback: async ({ id, rating }) => {
    const logs = loadLogs();
    const idx = logs.findIndex((e) => e.id === id);
    if (idx !== -1) {
      logs[idx].feedback = rating;
      saveLogs(logs);
    }
    return { ok: true, feedback: computeMetrics().feedback };
  },

  metrics: async () => ({ metrics: computeMetrics(), logs: loadLogs().slice(0, 80) }),

  clearLogs: async () => {
    saveLogs([]);
    return { ok: true };
  },

  exportLogsCSV: () => {
    const logs = loadLogs();
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
    const headers = ['timestamp', 'studentName', 'category', 'language', 'route', 'promptTokens', 'latencyMs', 'feedback', 'query'];
    const csv = [headers.join(','), ...logs.map((e) => headers.map((h) => esc(e[h])).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tit-bhopal-audit-log.csv';
    a.click();
    URL.revokeObjectURL(url);
  },

  createPassQR: async ({ studentName = 'Student', rollNo = '', category = 'general', question = '' }) => {
    const ticketId = `CD-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const office = CATEGORY_MAP[category] || CATEGORY_MAP.general;
    const payload = JSON.stringify({
      ticketId,
      institute: INSTITUTION.name,
      student: studentName,
      rollNo: rollNo || undefined,
      category,
      office: office.office,
      email: office.email,
      query: String(question).slice(0, 140),
      issuedAt: new Date().toISOString(),
    });
    const svg = await QRCode.toString(payload, {
      type: 'svg',
      margin: 1,
      width: 180,
      color: { dark: '#181816', light: '#FFFFFF' },
    });
    return {
      ticketId,
      office,
      fingerprint: `0x${fastHash(payload)}${fastHash(ticketId)}`,
      issuedAt: new Date().toISOString(),
      svg,
    };
  },
};
