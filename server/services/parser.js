import path from 'node:path';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import { CATEGORIES, HINDI_ROMAN_MARKERS } from './constants.js';
import { estimateTokens, shortHash, sha256 } from './store.js';

export function detectLanguageSimple(text) {
  const s = String(text || '');
  const devMatches = s.match(/[\u0900-\u097F]/g) || [];
  if (devMatches.length >= 2) {
    const latinWords = s.match(/[a-zA-Z]{2,}/g) || [];
    if (latinWords.length > 6 && devMatches.length < s.length * 0.25) return 'mixed';
    return 'hi';
  }
  const tokens = s.toLowerCase().match(/[a-z]+/g) || [];
  if (tokens.length === 0) return 'en';
  let romanHindiHits = 0;
  for (const t of tokens) {
    if (HINDI_ROMAN_MARKERS.has(t)) romanHindiHits += 1;
  }
  if (romanHindiHits >= 2 || (tokens.length <= 6 && romanHindiHits >= 1)) {
    return 'hinglish';
  }
  return 'en';
}

export function inferCategory(text, title = '') {
  const hay = `${title} ${title} ${text}`.toLowerCase();
  let best = { id: 'general', score: 0 };
  for (const cat of CATEGORIES) {
    let score = 0;
    for (const kw of cat.keywords) {
      const k = kw.toLowerCase();
      if (hay.includes(k)) {
        // Longer multi-word matches get slightly stronger weight
        score += k.includes(' ') ? 3 : k.length >= 6 ? 2 : 1;
      }
    }
    if (score > best.score) best = { id: cat.id, score };
  }
  return best.id;
}

export function inferDocType(category, sourceFormat = '') {
  const ext = sourceFormat.toLowerCase();
  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return 'Scanned Image Notice';
  if (['xlsx', 'xls', 'csv'].includes(ext)) return 'Spreadsheet / Table';
  const map = {
    fees: 'Fee Structure',
    exams: 'Exam Circular',
    timetable: 'Timetable / Calendar',
    hostel: 'Hostel & Mess Rules',
    admissions: 'Admissions Brochure',
    scholarships: 'Scholarship Policy',
    faculty: 'Faculty Directory',
    library: 'Library Rules',
    general: 'Campus Notice',
  };
  return map[category] || 'FAQ / Handbook';
}

export function extractEntities(text) {
  const s = String(text || '');
  const unique = (arr, limit = 10) => [...new Set(arr.map((x) => x.trim()).filter(Boolean))].slice(0, limit);

  const emails = unique(s.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || []);
  const amounts = unique(s.match(/(?:₹|Rs\.?|INR)\s?[\d,]+(?:\.\d{1,2})?/gi) || []);
  const dates = unique(
    s.match(
      /\b(?:\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s+\d{4})?|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/gi
    ) || []
  );
  const phones = unique(s.match(/(?:\+91[-\s]?)?\b[6-9]\d{9}\b|\+91-\d{2,4}-\d{4}-\d{4}/g) || []);
  const times = unique(s.match(/\b\d{1,2}:\d{2}\s?(?:AM|PM|am|pm)\b/g) || []);
  const headings = unique(
    s
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => /^#{1,3}\s+/.test(line) || (/^[A-Z][A-Za-z0-9 &/()-]{3,48}:$/.test(line)))
      .map((line) => line.replace(/^#{1,3}\s+/, '').replace(/:$/, '')),
    8
  );

  return {
    emails,
    amounts,
    dates,
    phones,
    times,
    headings,
  };
}

export function cleanText(raw) {
  return String(raw || '')
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function chunkText(rawText, { maxChars = 680, overlapChars = 90 } = {}) {
  const cleaned = cleanText(rawText);
  if (!cleaned) return [];

  const lines = cleaned.split('\n');
  const sections = [];
  let currentHeading = 'Overview';
  let buffer = [];

  const flush = () => {
    const content = buffer.join('\n').trim();
    if (content) {
      sections.push({ heading: currentHeading, text: content });
    }
    buffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const isHeading =
      /^#{1,3}\s+/.test(trimmed) ||
      (/^[A-Z][A-Za-z0-9\u0900-\u097F &/()–-]{2,56}$/.test(trimmed) &&
        !trimmed.endsWith('.') &&
        buffer.length > 0 &&
        line === trimmed);
    if (/^#{1,3}\s+/.test(trimmed)) {
      flush();
      currentHeading = trimmed.replace(/^#{1,3}\s+/, '').trim();
      continue;
    }
    if (isHeading && buffer.join('\n').length > 180) {
      flush();
      currentHeading = trimmed;
      continue;
    }
    buffer.push(line);
  }
  flush();

  const chunks = [];
  let idx = 1;
  for (const sec of sections) {
    const full = sec.text;
    if (full.length <= maxChars) {
      chunks.push({
        chunkId: `ch_${idx}`,
        heading: sec.heading,
        text: full,
        tokens: estimateTokens(`${sec.heading}\n${full}`),
      });
      idx += 1;
      continue;
    }

    // Split long section by paragraph/sentence boundaries with small overlap
    const paragraphs = full.split(/\n{2,}/);
    let current = '';
    for (const p of paragraphs) {
      if ((current + '\n\n' + p).length <= maxChars) {
        current = current ? `${current}\n\n${p}` : p;
      } else {
        if (current) {
          chunks.push({
            chunkId: `ch_${idx}`,
            heading: sec.heading,
            text: current.trim(),
            tokens: estimateTokens(`${sec.heading}\n${current}`),
          });
          idx += 1;
          const tail = current.slice(-overlapChars).trim();
          current = tail ? `${tail}\n${p}` : p;
        } else {
          // Hard slice if single paragraph is huge
          let start = 0;
          while (start < p.length) {
            const slice = p.slice(start, start + maxChars).trim();
            if (slice) {
              chunks.push({
                chunkId: `ch_${idx}`,
                heading: sec.heading,
                text: slice,
                tokens: estimateTokens(`${sec.heading}\n${slice}`),
              });
              idx += 1;
            }
            start += maxChars - overlapChars;
          }
          current = '';
        }
      }
    }
    if (current.trim()) {
      chunks.push({
        chunkId: `ch_${idx}`,
        heading: sec.heading,
        text: current.trim(),
        tokens: estimateTokens(`${sec.heading}\n${current}`),
      });
      idx += 1;
    }
  }

  return chunks;
}

export function buildDocRecord({
  title,
  docType,
  category,
  sourceName,
  sourceFormat,
  department,
  rawText,
  isSample = false,
  tags = [],
  extractionMethod = 'text',
  fields = [],
}) {
  const cleaned = cleanText(rawText);
  const resolvedCategory = category && category !== 'auto' ? category : inferCategory(cleaned, title);
  const resolvedType = docType && docType !== 'auto' ? docType : inferDocType(resolvedCategory, sourceFormat);
  const chunks = chunkText(cleaned);
  const entities = extractEntities(cleaned);
  const language = detectLanguageSimple(cleaned);
  const contentHash = sha256(cleaned);
  const id = `doc_${shortHash(`${title}|${sourceName}|${contentHash}`)}`;

  return {
    id,
    title: String(title || sourceName || 'Untitled Document').trim(),
    docType: resolvedType,
    category: resolvedCategory,
    department: String(department || 'General Administration').trim(),
    sourceName: String(sourceName || 'manual-entry.md').trim(),
    sourceFormat: String(sourceFormat || 'txt').toLowerCase().replace(/^\./, ''),
    extractionMethod,
    language,
    contentHash,
    shortHash: contentHash.slice(0, 12),
    rawText: cleaned,
    preview: cleaned.slice(0, 320),
    chunks,
    chunkCount: chunks.length,
    estimatedTokens: chunks.reduce((sum, c) => sum + c.tokens, 0),
    entities,
    tags: Array.isArray(tags) ? tags : [],
    fields: Array.isArray(fields) ? fields : [],
    isSample,
    createdAt: new Date().toISOString(),
  };
}

function jsonToReadableText(data, prefix = '') {
  if (data === null || data === undefined) return '';
  if (typeof data !== 'object') return `${prefix}${data}`;
  if (Array.isArray(data)) {
    return data
      .map((item, i) => {
        if (typeof item === 'object' && item !== null) {
          const kv = Object.entries(item)
            .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
            .join(' | ');
          return `- Row ${i + 1}: ${kv}`;
        }
        return `- ${item}`;
      })
      .join('\n');
  }
  return Object.entries(data)
    .map(([k, v]) => {
      if (typeof v === 'object' && v !== null) {
        return `\n## ${k}\n${jsonToReadableText(v)}`;
      }
      return `- ${k}: ${v}`;
    })
    .join('\n');
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(?:p|div|li|tr|h[1-6]|br)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"');
}

async function extractPdfText(buffer) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(buffer);
  const loadingTask = pdfjs.getDocument({
    data,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });
  const pdf = await loadingTask.promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    let lastY = null;
    let pageLines = [];
    let curLine = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const y = item.transform ? Math.round(item.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
        if (curLine.length) pageLines.push(curLine.join(' ').trim());
        curLine = [];
      }
      if (item.str.trim()) curLine.push(item.str);
      lastY = y;
    }
    if (curLine.length) pageLines.push(curLine.join(' ').trim());
    const text = pageLines.join('\n').trim();
    if (text) {
      pages.push(`## Page ${i}\n${text}`);
    }
  }
  return pages.join('\n\n');
}

function extractSpreadsheetText(buffer, ext = '') {
  const workbook = ['csv', 'tsv'].includes(ext)
    ? XLSX.read(buffer.toString('utf8'), { type: 'string' })
    : XLSX.read(buffer, { type: 'buffer' });
  const parts = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    const nonEmpty = rows.filter((r) => r.some((cell) => String(cell).trim() !== ''));
    if (nonEmpty.length === 0) continue;

    const header = nonEmpty[0].map((h) => String(h).trim());
    const lines = [`## Sheet: ${sheetName}`];
    if (nonEmpty.length === 1) {
      lines.push(`- ${header.join(' | ')}`);
    } else {
      for (let i = 1; i < nonEmpty.length; i += 1) {
        const row = nonEmpty[i];
        const kv = row
          .map((cell, ci) => {
            const val = String(cell).trim();
            if (!val) return null;
            const col = header[ci] || `Col${ci + 1}`;
            return `${col}: ${val}`;
          })
          .filter(Boolean)
          .join(' | ');
        if (kv) lines.push(`- ${kv}`);
      }
    }
    parts.push(lines.join('\n'));
  }
  return parts.join('\n\n');
}

async function extractImageWithGroqVision(buffer, mimeType) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is missing in .env; cannot run image OCR.');
  }
  const visionModel = process.env.GROQ_VISION_MODEL || 'qwen/qwen3.8-27b';
  const base64 = buffer.toString('base64');
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: visionModel,
      temperature: 0.1,
      max_tokens: 1400,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Extract ALL text, tables, dates, fees, room numbers, contacts, Hindi/English lines, and headings from this college document image accurately as clean structured markdown. Preserve numbers and spellings exactly. Do not add commentary.',
            },
            {
              type: 'image_url',
              image_url: {
                url: `data:${mimeType || 'image/jpeg'};base64,${base64}`,
              },
            },
          ],
        },
      ],
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Vision OCR failed (${res.status}): ${errText.slice(0, 220)}`);
  }
  const data = await res.json();
  const extracted = data?.choices?.[0]?.message?.content?.trim();
  if (!extracted) {
    throw new Error('Vision OCR returned empty text.');
  }
  return extracted;
}

export async function parseUploadedFile(file) {
  const originalName = file.originalname || 'document.txt';
  const ext = path.extname(originalName).toLowerCase().replace(/^\./, '') || 'txt';
  const baseTitle = path.basename(originalName, path.extname(originalName)).replace(/[_-]+/g, ' ').trim();
  const buffer = file.buffer;

  let text = '';
  let extractionMethod = 'utf8-text';

  if (ext === 'pdf') {
    text = await extractPdfText(buffer);
    extractionMethod = 'pdfjs-dist';
  } else if (ext === 'docx') {
    const result = await mammoth.extractRawText({ buffer });
    text = result.value || '';
    extractionMethod = 'mammoth-docx';
  } else if (['xlsx', 'xls', 'csv', 'tsv'].includes(ext)) {
    text = extractSpreadsheetText(buffer, ext);
    extractionMethod = 'xlsx-structured-rows';
  } else if (ext === 'json') {
    const raw = buffer.toString('utf8');
    try {
      const parsed = JSON.parse(raw);
      text = jsonToReadableText(parsed);
      extractionMethod = 'json-flatten';
    } catch {
      text = raw;
    }
  } else if (ext === 'html' || ext === 'htm' || ext === 'xml') {
    text = stripHtml(buffer.toString('utf8'));
    extractionMethod = 'html-xml-strip';
  } else if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    text = await extractImageWithGroqVision(buffer, file.mimetype);
    extractionMethod = 'groq-vision-ocr';
  } else {
    // .txt, .md, .yaml, .yml, .log, .rtf, any plain text format
    text = buffer.toString('utf8');
    extractionMethod = 'plain-text';
  }

  return {
    title: baseTitle || originalName,
    sourceName: originalName,
    sourceFormat: ext,
    extractionMethod,
    rawText: cleanText(text),
  };
}
