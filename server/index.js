import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import QRCode from 'qrcode';
import { CATEGORIES, CATEGORY_MAP, DOC_TYPES } from './services/constants.js';
import { SEED_VERSION, INSTITUTION } from './services/seedData.js';
import {
  initStore,
  loadKB,
  saveKB,
  getLogs,
  appendLog,
  setLogFeedback,
  clearLogs,
  getCacheEntry,
  setCacheEntry,
  invalidateCache,
  computeMetrics,
  shortHash,
} from './services/store.js';
import { buildDocRecord, parseUploadedFile } from './services/parser.js';
import { runPreflightTriage } from './services/classifier.js';
import { retrieveChunks } from './services/retriever.js';
import {
  generateGroundedAnswer,
  buildNotFoundReply,
  getFollowUps,
} from './services/groqService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3005);

// Boot store with sample college documentation on first run
initStore(buildDocRecord);

app.use(express.json({ limit: '4mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

function summarizeDoc(doc) {
  return {
    id: doc.id,
    title: doc.title,
    docType: doc.docType,
    category: doc.category,
    department: doc.department,
    sourceName: doc.sourceName,
    sourceFormat: doc.sourceFormat,
    extractionMethod: doc.extractionMethod,
    language: doc.language,
    shortHash: doc.shortHash,
    preview: doc.preview,
    chunkCount: doc.chunkCount,
    estimatedTokens: doc.estimatedTokens,
    entities: doc.entities,
    tags: doc.tags,
    isSample: Boolean(doc.isSample),
    createdAt: doc.createdAt,
  };
}

// Health & capabilities
app.get('/api/health', (_req, res) => {
  const kb = loadKB() || { documents: [] };
  res.json({
    ok: true,
    brand: 'chalkdesk',
    mascot: 'Tito',
    institution: INSTITUTION,
    seedVersion: SEED_VERSION,
    groqConfigured: Boolean(process.env.GROQ_API_KEY),
    models: {
      fast: process.env.GROQ_FAST_MODEL || 'qwen/qwen3.8-27b',
      pro: process.env.GROQ_PRO_MODEL || 'openai/gpt-oss-120b',
      vision: process.env.GROQ_VISION_MODEL || 'qwen/qwen3.8-27b',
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
    documentsCount: kb.documents.length,
    supportedFormats: [
      'pdf', 'docx', 'xlsx', 'xls', 'csv', 'tsv',
      'json', 'md', 'txt', 'html', 'xml', 'yaml', 'yml',
      'png', 'jpg', 'jpeg', 'webp',
    ],
  });
});

// List documents
app.get('/api/docs', (_req, res) => {
  const kb = loadKB() || { documents: [] };
  res.json({
    documents: kb.documents.map(summarizeDoc),
    updatedAt: kb.updatedAt,
  });
});

// Get single doc with full chunks & rawText
app.get('/api/docs/:id', (req, res) => {
  const kb = loadKB() || { documents: [] };
  const doc = kb.documents.find((d) => d.id === req.params.id);
  if (!doc) return res.status(404).json({ error: 'Document not found.' });
  res.json({ document: doc });
});

// Upload any college document file
app.post('/api/docs/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please attach a document file.' });
    }
    const parsed = await parseUploadedFile(req.file);
    if (!parsed.rawText || parsed.rawText.trim().length < 10) {
      return res.status(422).json({
        error:
          'Could not extract readable text from this file. For scanned PDFs, export pages as PNG/JPG so Groq Vision OCR can read them, or paste text directly.',
      });
    }

    const kb = loadKB() || { version: 1, documents: [] };
    const docRecord = buildDocRecord({
      title: req.body.title?.trim() || parsed.title,
      docType: req.body.docType || 'auto',
      category: req.body.category || 'auto',
      department: req.body.department?.trim() || 'Uploaded Department',
      sourceName: parsed.sourceName,
      sourceFormat: parsed.sourceFormat,
      extractionMethod: parsed.extractionMethod,
      rawText: parsed.rawText,
      isSample: false,
      tags: req.body.tags
        ? String(req.body.tags)
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
        : ['uploaded'],
    });

    const dup = kb.documents.find((d) => d.contentHash === docRecord.contentHash);
    if (dup) {
      return res.status(200).json({
        duplicate: true,
        message: 'Identical document already indexed (matched by SHA-256 hash).',
        document: summarizeDoc(dup),
      });
    }

    kb.documents.unshift(docRecord);
    saveKB(kb);
    invalidateCache();

    res.status(201).json({
      duplicate: false,
      document: docRecord,
      summary: summarizeDoc(docRecord),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to parse uploaded document.' });
  }
});

// Add manual text or structured key-value college document
app.post('/api/docs/manual', (req, res) => {
  try {
    const { title, docType, category, department, content, fields, tags } = req.body || {};
    let composed = String(content || '').trim();
    const cleanFields = Array.isArray(fields)
      ? fields.filter((f) => f && String(f.key || '').trim() && String(f.value || '').trim())
      : [];

    if (cleanFields.length > 0) {
      const kvBlock = cleanFields
        .map((f) => `- ${String(f.key).trim()}: ${String(f.value).trim()}`)
        .join('\n');
      composed = composed ? `${composed}\n\n## Structured Fields\n${kvBlock}` : `## Structured Fields\n${kvBlock}`;
    }

    if (!composed || composed.length < 10) {
      return res.status(400).json({ error: 'Add at least 10 characters of text or structured key-value rows.' });
    }

    const kb = loadKB() || { version: 1, documents: [] };
    const docRecord = buildDocRecord({
      title: title?.trim() || 'Campus Rule Entry',
      docType: docType || 'auto',
      category: category || 'auto',
      department: department?.trim() || 'Administration',
      sourceName: `${(title || 'manual-doc').toLowerCase().replace(/[^a-z0-9]+/g, '_')}.md`,
      sourceFormat: 'md',
      extractionMethod: cleanFields.length ? 'structured-builder' : 'manual-text',
      rawText: composed,
      isSample: false,
      fields: cleanFields,
      tags: Array.isArray(tags)
        ? tags
        : String(tags || 'manual')
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
    });

    const dup = kb.documents.find((d) => d.contentHash === docRecord.contentHash);
    if (dup) {
      return res.status(200).json({
        duplicate: true,
        message: 'Identical content already exists in the knowledge base.',
        document: summarizeDoc(dup),
      });
    }

    kb.documents.unshift(docRecord);
    saveKB(kb);
    invalidateCache();

    res.status(201).json({ duplicate: false, document: docRecord, summary: summarizeDoc(docRecord) });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to save manual document.' });
  }
});

// Update metadata of an existing document (title, category, docType, department, tags)
app.patch('/api/docs/:id', (req, res) => {
  const kb = loadKB() || { documents: [] };
  const idx = kb.documents.findIndex((d) => d.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Document not found.' });

  const existing = kb.documents[idx];
  const { title, category, docType, department, tags } = req.body || {};

  const updated = {
    ...existing,
    title: typeof title === 'string' && title.trim() ? title.trim() : existing.title,
    category:
      typeof category === 'string' && CATEGORY_MAP[category] ? category : existing.category,
    docType: typeof docType === 'string' && docType.trim() ? docType.trim() : existing.docType,
    department:
      typeof department === 'string' && department.trim()
        ? department.trim()
        : existing.department,
    tags: Array.isArray(tags)
      ? tags.map((t) => String(t).trim()).filter(Boolean)
      : typeof tags === 'string'
        ? tags.split(',').map((t) => t.trim()).filter(Boolean)
        : existing.tags,
    updatedAt: new Date().toISOString(),
  };

  kb.documents[idx] = updated;
  saveKB(kb);
  invalidateCache();
  res.json({ ok: true, document: updated, summary: summarizeDoc(updated) });
});

// Delete a document
app.delete('/api/docs/:id', (req, res) => {
  const kb = loadKB() || { documents: [] };
  const before = kb.documents.length;
  kb.documents = kb.documents.filter((d) => d.id !== req.params.id);
  if (kb.documents.length === before) {
    return res.status(404).json({ error: 'Document not found.' });
  }
  saveKB(kb);
  invalidateCache();
  res.json({ ok: true, remaining: kb.documents.length });
});

// Reset knowledge base to starter sample docs
app.post('/api/docs/reset-samples', (_req, res) => {
  const dataDir = path.resolve(__dirname, 'data');
  const kbPath = path.join(dataDir, 'kb.json');
  if (fs.existsSync(kbPath)) fs.unlinkSync(kbPath);
  initStore(buildDocRecord);
  invalidateCache();
  const kb = loadKB() || { documents: [] };
  res.json({ ok: true, documents: kb.documents.map(summarizeDoc) });
});

// Zero-cost Triage Simulator (inspect routing, category, language, retrieved chunks without spending Groq tokens)
app.post('/api/triage/simulate', (req, res) => {
  const { message = '', studentName = 'Student', preferredLanguage = 'auto', category = 'auto' } = req.body || {};
  const kb = loadKB() || { documents: [] };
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

  const savingsPct =
    retrieval.naiveTokens > 0
      ? Math.max(0, Math.round(((retrieval.naiveTokens - retrieval.contextTokens) / retrieval.naiveTokens) * 100))
      : 100;

  res.json({
    triage,
    retrieval: {
      bestScore: retrieval.bestScore,
      totalCandidates: retrieval.totalCandidates,
      naiveTokens: retrieval.naiveTokens,
      contextTokens: retrieval.contextTokens,
      estimatedSavingsPct: savingsPct,
      expandedTerms: retrieval.expandedTerms,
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
  });
});

// Core Chat Endpoint — 3-pillar pipeline
app.post('/api/chat', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {
      message = '',
      studentName = 'Student',
      rollNo = '',
      preferredLanguage = 'auto',
      category = 'auto',
      preferredTier = 'auto',
      forceFresh = false,
      useContext = true,
      strictDocMode = true,
      outputTactics = true,
      history = [],
    } = req.body || {};

    const kb = loadKB() || { documents: [] };
    const naiveTokens = Math.max(
      1200,
      kb.documents.reduce((s, d) => s + (d.estimatedTokens || 0), 0)
    );

    // Pillar 3: Pre-flight exceptional handling, language detection, & categorization
    const triage = runPreflightTriage({
      message,
      studentName,
      preferredLanguage,
      forcedCategory: category,
    });

    if (triage.action !== 'retrieve_and_answer') {
      const latencyMs = Date.now() - startedAt;
      const logEntry = appendLog({
        studentName,
        rollNo,
        query: String(message).slice(0, 220),
        category: triage.category,
        language: triage.language,
        route: triage.route,
        model: 'local-guardrail',
        apiCalled: false,
        promptTokens: 0,
        completionTokens: 0,
        naiveTokens,
        confidence: triage.categoryMeta?.confidence || 0,
        latencyMs,
        reason: triage.reason,
      });

      return res.json({
        id: logEntry.id,
        answer: triage.reply,
        category: triage.category,
        language: triage.language,
        route: triage.route,
        model: 'local-guardrail',
        apiCalled: false,
        confidence: triage.categoryMeta?.confidence || 0,
        citations: [],
        followUps: [],
        suggestedCategories: triage.suggestedCategories || [],
        suggestedQueries: triage.suggestedQueries || [],
        metrics: {
          promptTokens: 0,
          completionTokens: 0,
          naiveTokens,
          tokensSaved: naiveTokens,
          savingsPct: 100,
          latencyMs,
        },
        trace: {
          triageAction: triage.action,
          triageReason: triage.reason,
          langSource: triage.langInfo?.source,
          categorySource: triage.categoryMeta?.source,
          matchedKeywords: triage.categoryMeta?.matchedKeywords || [],
          expandedTerms: [],
          totalChunksScanned: kb.documents.reduce((s, d) => s + (d.chunks?.length || 0), 0),
          fallbackReason: null,
          pipelineStep: triage.action === 'block' || triage.action === 'clarify' ? 'fallback' : 'guard',
        },
      });
    }

    // Layer 3: Check normalized semantic-key cache (0 tokens!)
    const normalizedKey = shortHash(
      [
        triage.cleanedQuery.toLowerCase().replace(/[^a-z0-9\u0900-\u097F]+/g, ' ').trim(),
        triage.category,
        triage.language,
        preferredTier,
        strictDocMode ? 'strict' : 'hybrid',
        outputTactics ? 'tactics' : 'minimal',
        kb.updatedAt || 'v1',
      ].join('|')
    );

    const cached = forceFresh ? null : getCacheEntry(normalizedKey);
    if (cached) {
      const latencyMs = Date.now() - startedAt;
      const logEntry = appendLog({
        studentName,
        rollNo,
        query: triage.cleanedQuery.slice(0, 220),
        category: cached.category,
        language: cached.language,
        route: 'CACHE-HIT',
        model: cached.model,
        apiCalled: false,
        promptTokens: 0,
        completionTokens: 0,
        naiveTokens,
        confidence: cached.confidence,
        latencyMs,
        reason: 'Served from normalized local response cache (0 API tokens).',
      });
      return res.json({
        ...cached,
        id: logEntry.id,
        route: 'CACHE-HIT',
        apiCalled: false,
        metrics: {
          ...cached.metrics,
          promptTokens: 0,
          completionTokens: 0,
          tokensSaved: naiveTokens,
          savingsPct: 100,
          latencyMs,
        },
        trace: {
          ...cached.trace,
          triageReason: 'Exact normalized query hit local cache — 0 Groq API tokens spent.',
          pipelineStep: 'cache',
        },
      });
    }

    // Layer 4: Cross-lingual hybrid retrieval (BM25 + category boost + entity boost)
    const retrieval = retrieveChunks({
      query: triage.cleanedQuery,
      documents: kb.documents,
      predictedCategory: triage.category,
      categoryForced: category !== 'auto',
      topK: 4,
      maxContextTokens: 1050,
    });

    // If no relevant chunks found in uploaded docs, handle cleanly without burning a 70B call!
    if (retrieval.chunks.length === 0 || retrieval.bestScore < 1.1) {
      const latencyMs = Date.now() - startedAt;
      const reply = buildNotFoundReply({
        studentName: studentName.split(' ')[0] || 'Student',
        language: triage.language,
        category: triage.category,
      });
      const logEntry = appendLog({
        studentName,
        rollNo,
        query: triage.cleanedQuery.slice(0, 220),
        category: triage.category,
        language: triage.language,
        route: 'OUT-OF-DOCS',
        model: 'local-retriever',
        apiCalled: false,
        promptTokens: 0,
        completionTokens: 0,
        naiveTokens,
        confidence: 0.18,
        latencyMs,
        reason: `Best retrieval score (${retrieval.bestScore}) below threshold 1.1 — avoided wasted LLM call.`,
      });
      return res.json({
        id: logEntry.id,
        answer: reply,
        category: triage.category,
        language: triage.language,
        route: 'OUT-OF-DOCS',
        model: 'local-retriever',
        apiCalled: false,
        confidence: 0.18,
        citations: [],
        followUps: getFollowUps(triage.category, triage.language),
        suggestedCategories: [triage.category],
        escalationOffice: CATEGORY_MAP[triage.category] || CATEGORY_MAP.general,
        metrics: {
          promptTokens: 0,
          completionTokens: 0,
          naiveTokens,
          tokensSaved: naiveTokens,
          savingsPct: 100,
          latencyMs,
        },
        trace: {
          triageAction: 'out_of_docs',
          triageReason: `Score ${retrieval.bestScore} < 1.1 threshold — returned safe campus desk fallback.`,
          langSource: triage.langInfo?.source,
          categorySource: triage.categoryMeta?.source,
          matchedKeywords: triage.categoryMeta?.matchedKeywords || [],
          expandedTerms: retrieval.expandedTerms,
          totalChunksScanned: retrieval.totalCandidates,
          fallbackReason: null,
          pipelineStep: 'fallback',
        },
      });
    }

    // Pillar 2: Tiered Groq synthesis with proven output tactics
    const effectiveComplexity =
      preferredTier === 'pro' ? 'complex' : preferredTier === 'fast' ? 'simple' : triage.complexity;
    const llm = await generateGroundedAnswer({
      query: triage.cleanedQuery,
      chunks: retrieval.chunks,
      studentName: studentName.split(' ')[0] || 'Student',
      language: triage.language,
      category: triage.category,
      complexity: effectiveComplexity,
      preferredTier,
      history: useContext ? history : [],
      strictDocMode,
      outputTactics,
    });

    const latencyMs = Date.now() - startedAt;
    const tokensSaved = Math.max(0, naiveTokens - llm.promptTokens);
    const savingsPct = naiveTokens > 0 ? Math.round((tokensSaved / naiveTokens) * 100) : 0;
    const confidence = Number(
      Math.min(0.97, 0.48 + Math.min(retrieval.bestScore, 10) * 0.045 + (retrieval.chunks.length > 1 ? 0.04 : 0)).toFixed(2)
    );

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

    const responsePayload = {
      answer: llm.text,
      category: triage.category,
      language: triage.language,
      route: llm.route,
      model: llm.model,
      apiCalled: llm.apiCalled,
      confidence,
      citations,
      followUps: getFollowUps(triage.category, triage.language),
      suggestedCategories: [],
      escalationOffice: confidence < 0.65 ? CATEGORY_MAP[triage.category] || CATEGORY_MAP.general : null,
      metrics: {
        promptTokens: llm.promptTokens,
        completionTokens: llm.completionTokens,
        naiveTokens,
        tokensSaved,
        savingsPct,
        latencyMs,
      },
      trace: {
        triageAction: 'grounded_answer',
        triageReason: triage.reason,
        langSource: triage.langInfo?.source,
        categorySource: triage.categoryMeta?.source,
        matchedKeywords: triage.categoryMeta?.matchedKeywords || [],
        expandedTerms: retrieval.expandedTerms,
        totalChunksScanned: retrieval.totalCandidates,
        contextTokens: retrieval.contextTokens,
        outputTacticsApplied: outputTactics
          ? ['grounding-lock', 'inline-citations', 'structured-bullets', 'language-mirror', 'history-cap-2']
          : ['minimal-prompt'],
        fallbackReason: llm.fallbackReason,
        pipelineStep: llm.route === 'EXTRACTIVE-FALLBACK' ? 'fallback' : 'synthesis',
      },
    };

    const logEntry = appendLog({
      studentName,
      rollNo,
      query: triage.cleanedQuery.slice(0, 220),
      category: triage.category,
      language: triage.language,
      route: llm.route,
      model: llm.model,
      apiCalled: llm.apiCalled,
      promptTokens: llm.promptTokens,
      completionTokens: llm.completionTokens,
      naiveTokens,
      confidence,
      latencyMs,
      reason: llm.fallbackReason || `${triage.reason} · ${citations.length} chunks cited.`,
    });

    if (llm.apiCalled) {
      setCacheEntry(normalizedKey, responsePayload);
    }

    res.json({ id: logEntry.id, ...responsePayload });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Internal chat resolution error.' });
  }
});

// Feedback on assistant replies (thumbs up / down)
app.post('/api/feedback', (req, res) => {
  const { id, rating, note = '' } = req.body || {};
  if (!id) return res.status(400).json({ error: 'Missing message log id.' });
  const updated = setLogFeedback(id, rating, note);
  if (!updated) return res.status(404).json({ error: 'Log entry not found.' });
  res.json({ ok: true, entry: updated, feedback: computeMetrics().feedback });
});

// Export audit log as CSV
app.get('/api/logs/export', (_req, res) => {
  const logs = getLogs();
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
  const headers = [
    'timestamp',
    'studentName',
    'rollNo',
    'category',
    'language',
    'route',
    'model',
    'promptTokens',
    'completionTokens',
    'naiveTokens',
    'confidence',
    'latencyMs',
    'feedback',
    'query',
    'reason',
  ];
  const rows = [
    headers.join(','),
    ...logs.map((e) => headers.map((h) => esc(e[h])).join(',')),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="chalkdesk-audit-log.csv"');
  res.send(rows.join('\n'));
});

// Analytics & Guardrail Logs
app.get('/api/metrics', (_req, res) => {
  res.json({
    metrics: computeMetrics(),
    logs: getLogs().slice(0, 80),
  });
});

app.delete('/api/logs', (_req, res) => {
  clearLogs();
  invalidateCache();
  res.json({ ok: true });
});

// Printable Helpdesk Pass QR Code SVG
app.post('/api/pass/qr', async (req, res) => {
  try {
    const { studentName = 'Student', rollNo = '', category = 'general', question = '' } = req.body || {};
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
    res.json({
      ticketId,
      office,
      fingerprint: `0x${shortHash(payload)}${shortHash(ticketId)}`,
      issuedAt: new Date().toISOString(),
      svg,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to generate QR pass.' });
  }
});

// Serve built frontend in production / single-port mode
const distDir = path.resolve(__dirname, '../dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`\n  chalkdesk server running → http://localhost:${PORT}`);
  console.log(`  Groq API key: ${process.env.GROQ_API_KEY ? 'configured' : 'MISSING'}`);
  console.log(`  KB docs loaded: ${(loadKB()?.documents || []).length}\n`);
});
