import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SEED_DOCUMENTS, SEED_VERSION } from './seedData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const KB_PATH = path.join(DATA_DIR, 'kb.json');
const LOGS_PATH = path.join(DATA_DIR, 'logs.json');
const CACHE_PATH = path.join(DATA_DIR, 'cache.json');

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function sha256(text) {
  return crypto.createHash('sha256').update(String(text || '')).digest('hex');
}

export function shortHash(text) {
  return sha256(text).slice(0, 12);
}

export function estimateTokens(text) {
  const s = String(text || '').trim();
  if (!s) return 0;
  // Rough multilingual token estimate: Devanagari chars take ~1.6 tokens/word, ASCII ~1.3 tokens/word
  const devanagariMatches = s.match(/[\u0900-\u097F]/g);
  const devCount = devanagariMatches ? devanagariMatches.length : 0;
  const asciiPart = s.replace(/[\u0900-\u097F]+/g, ' ');
  return Math.max(1, Math.ceil(asciiPart.length / 4 + devCount * 0.65));
}

function readJson(filePath, fallback) {
  ensureDir();
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  ensureDir();
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

export function loadKB() {
  const data = readJson(KB_PATH, null);
  if (data && Array.isArray(data.documents) && data.documents.length > 0) {
    return data;
  }
  return null;
}

export function saveKB(kb) {
  kb.updatedAt = new Date().toISOString();
  writeJson(KB_PATH, kb);
  return kb;
}

export function initStore(buildDocRecord) {
  ensureDir();
  const existing = loadKB();
  const buildSeeds = () =>
    SEED_DOCUMENTS.map((seed) =>
      buildDocRecord({
        title: seed.title,
        docType: seed.docType,
        category: seed.category,
        sourceName: seed.sourceName,
        sourceFormat: seed.sourceFormat,
        department: seed.department,
        rawText: seed.content,
        isSample: true,
        tags: seed.tags || [],
      })
    );

  if (!existing) {
    saveKB({
      version: 1,
      seedVersion: SEED_VERSION,
      institution: 'Technocrats Institute of Technology, Bhopal',
      documents: buildSeeds(),
      updatedAt: new Date().toISOString(),
    });
  } else if (existing.seedVersion !== SEED_VERSION) {
    // Preserve user-uploaded custom docs while upgrading sample docs to TIT Bhopal v2 dataset
    const userDocs = (existing.documents || []).filter((d) => !d.isSample);
    saveKB({
      version: 1,
      seedVersion: SEED_VERSION,
      institution: 'Technocrats Institute of Technology, Bhopal',
      documents: [...userDocs, ...buildSeeds()],
      updatedAt: new Date().toISOString(),
    });
    invalidateCache();
  }
  if (!fs.existsSync(LOGS_PATH)) {
    writeJson(LOGS_PATH, { events: [] });
  }
  if (!fs.existsSync(CACHE_PATH)) {
    writeJson(CACHE_PATH, { entries: {} });
  }
}

export function getLogs() {
  return readJson(LOGS_PATH, { events: [] }).events || [];
}

export function appendLog(event) {
  const logs = getLogs();
  const entry = {
    id: `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...event,
  };
  logs.unshift(entry);
  // Keep latest 250 events
  writeJson(LOGS_PATH, { events: logs.slice(0, 250) });
  return entry;
}

export function setLogFeedback(id, rating, note = '') {
  const logs = getLogs();
  const idx = logs.findIndex((e) => e.id === id);
  if (idx === -1) return null;
  logs[idx] = {
    ...logs[idx],
    feedback: rating === 'up' || rating === 'down' ? rating : null,
    feedbackNote: String(note || '').slice(0, 200),
    feedbackAt: new Date().toISOString(),
  };
  writeJson(LOGS_PATH, { events: logs });
  return logs[idx];
}

export function clearLogs() {
  writeJson(LOGS_PATH, { events: [] });
}

export function getCacheMap() {
  return readJson(CACHE_PATH, { entries: {} }).entries || {};
}

export function getCacheEntry(key) {
  const map = getCacheMap();
  const item = map[key];
  if (!item) return null;
  // Expire after 24 hours
  if (Date.now() - item.cachedAt > 24 * 60 * 60 * 1000) return null;
  return item;
}

export function setCacheEntry(key, value) {
  const map = getCacheMap();
  map[key] = { ...value, cachedAt: Date.now() };
  const keys = Object.keys(map);
  if (keys.length > 200) {
    keys
      .sort((a, b) => map[a].cachedAt - map[b].cachedAt)
      .slice(0, keys.length - 200)
      .forEach((k) => delete map[k]);
  }
  writeJson(CACHE_PATH, { entries: map });
}

export function invalidateCache() {
  writeJson(CACHE_PATH, { entries: {} });
}

export function computeMetrics() {
  const kb = loadKB() || { documents: [] };
  const logs = getLogs();
  const totalKBChunks = kb.documents.reduce((acc, d) => acc + (d.chunks?.length || 0), 0);
  const totalKBTokens = kb.documents.reduce((acc, d) => acc + (d.estimatedTokens || 0), 0);

  let totalQueries = 0;
  let apiCallsMade = 0;
  let apiCallsAvoided = 0;
  let promptTokensUsed = 0;
  let completionTokensUsed = 0;
  let naiveTokensBaseline = 0;
  let latencySum = 0;
  let latencyCount = 0;

  const byCategory = {};
  const byLanguage = { en: 0, hi: 0, hinglish: 0 };
  const byRoute = {};
  let feedbackUp = 0;
  let feedbackDown = 0;

  for (const e of logs) {
    totalQueries += 1;
    const cat = e.category || 'general';
    byCategory[cat] = (byCategory[cat] || 0) + 1;

    const lang = e.language || 'en';
    if (byLanguage[lang] !== undefined) byLanguage[lang] += 1;
    else byLanguage[lang] = 1;

    const route = e.route || 'UNKNOWN';
    byRoute[route] = (byRoute[route] || 0) + 1;

    if (e.apiCalled) apiCallsMade += 1;
    else apiCallsAvoided += 1;

    if (e.feedback === 'up') feedbackUp += 1;
    if (e.feedback === 'down') feedbackDown += 1;

    promptTokensUsed += e.promptTokens || 0;
    completionTokensUsed += e.completionTokens || 0;
    naiveTokensBaseline += e.naiveTokens || totalKBTokens || 1500;

    if (typeof e.latencyMs === 'number') {
      latencySum += e.latencyMs;
      latencyCount += 1;
    }
  }

  const totalTokensUsed = promptTokensUsed + completionTokensUsed;
  const tokensSaved = Math.max(0, naiveTokensBaseline - promptTokensUsed);
  const savingsPct =
    naiveTokensBaseline > 0 ? Math.round((tokensSaved / naiveTokensBaseline) * 100) : 0;

  return {
    documentsCount: kb.documents.length,
    chunksCount: totalKBChunks,
    kbTokens: totalKBTokens,
    totalQueries,
    apiCallsMade,
    apiCallsAvoided,
    avoidedPct: totalQueries > 0 ? Math.round((apiCallsAvoided / totalQueries) * 100) : 0,
    promptTokensUsed,
    completionTokensUsed,
    totalTokensUsed,
    naiveTokensBaseline,
    tokensSaved,
    savingsPct,
    avgLatencyMs: latencyCount > 0 ? Math.round(latencySum / latencyCount) : 0,
    byCategory,
    byLanguage,
    byRoute,
    feedback: {
      up: feedbackUp,
      down: feedbackDown,
      total: feedbackUp + feedbackDown,
      pct:
        feedbackUp + feedbackDown > 0
          ? Math.round((feedbackUp / (feedbackUp + feedbackDown)) * 100)
          : null,
    },
    recentExceptions: logs
      .filter((e) =>
        [
          'GUARDRAIL-BLOCK',
          'OFF-TOPIC-LOCAL',
          'CLARIFY-LOCAL',
          'OUT-OF-DOCS',
          'EXTRACTIVE-FALLBACK',
        ].includes(e.route)
      )
      .slice(0, 20),
  };
}
