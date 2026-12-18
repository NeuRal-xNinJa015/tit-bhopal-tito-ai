import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Plus,
  X,
  Trash2,
  RotateCcw,
  FileText,
  FileSpreadsheet,
  Image as ImageIcon,
  FileJson,
  CheckCircle2,
  Search,
  MessageSquare,
  Pencil,
  Check,
  AlertCircle,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { CATEGORY_LABELS } from '../lib/i18n.js';

const DOC_CATEGORIES = [
  'auto',
  'fees',
  'exams',
  'timetable',
  'hostel',
  'scholarships',
  'admissions',
  'faculty',
  'library',
  'general',
];

const ALLOWED_EXTS = new Set([
  'pdf', 'docx', 'xlsx', 'xls', 'csv', 'tsv', 'json', 'md', 'txt',
  'html', 'htm', 'xml', 'yaml', 'yml', 'log', 'rtf', 'png', 'jpg', 'jpeg', 'webp',
]);

function FormatIcon({ format }) {
  const f = String(format || '').toLowerCase();
  if (['xlsx', 'xls', 'csv', 'tsv'].includes(f)) return <FileSpreadsheet className="w-4 h-4" />;
  if (['png', 'jpg', 'jpeg', 'webp'].includes(f)) return <ImageIcon className="w-4 h-4" />;
  if (['json', 'xml', 'yaml', 'yml'].includes(f)) return <FileJson className="w-4 h-4" />;
  return <FileText className="w-4 h-4" />;
}

export default function DocsView({ docs, docTypes, onRefreshDocs, onAskDoc, pushToast }) {
  const [docsViewMode, setDocsViewMode] = useState('studio'); // 'studio' | 'library'
  const [mobileInspect, setMobileInspect] = useState(false);
  const [mode, setMode] = useState('upload'); // 'upload' | 'manual'
  const [category, setCategory] = useState('auto');
  const [docType, setDocType] = useState('auto');
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [tags, setTags] = useState('');
  const [manualContent, setManualContent] = useState('');
  const [kvRows, setKvRows] = useState([
    { key: 'Exam Fee', value: '' },
    { key: 'Last Date', value: '' },
  ]);
  const [dragActive, setDragActive] = useState(false);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [uploadStatuses, setUploadStatuses] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [inspectedDoc, setInspectedDoc] = useState(null);
  const [inspectorTab, setInspectorTab] = useState('chunks'); // 'chunks' | 'raw'
  const [editingMeta, setEditingMeta] = useState(false);
  const [metaDraft, setMetaDraft] = useState({ title: '', category: 'general', department: '', tags: '' });

  const [filterCat, setFilterCat] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all'); // 'all' | 'sample' | 'uploaded'
  const [search, setSearch] = useState('');

  const fileInputRef = useRef(null);

  const loadFullDoc = async (id) => {
    try {
      const res = await api.getDoc(id);
      setInspectedDoc(res.document);
      setEditingMeta(false);
    } catch {
      setInspectedDoc(null);
    }
  };

  // Keep inspectedDoc synchronized whenever docs change (handles delete & reset samples!)
  useEffect(() => {
    if (docs.length === 0) {
      setInspectedDoc(null);
      return;
    }
    const stillExists = inspectedDoc && docs.some((d) => d.id === inspectedDoc.id);
    if (!stillExists) {
      loadFullDoc(docs[0].id);
    }
  }, [docs]);

  const handleFilesPick = (fileList) => {
    const arr = Array.from(fileList || []);
    if (arr.length === 0) return;

    const valid = [];
    const rejected = [];
    for (const file of arr) {
      const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
      if (!ALLOWED_EXTS.has(ext)) {
        rejected.push(`${file.name} (unsupported .${ext || 'file'})`);
      } else if (file.size > 15 * 1024 * 1024) {
        rejected.push(`${file.name} (> 15MB limit)`);
      } else {
        valid.push(file);
      }
    }

    if (rejected.length > 0) {
      setError(`Skipped: ${rejected.join(', ')}`);
    } else {
      setError('');
    }

    if (valid.length > 0) {
      setPendingFiles((prev) => [...prev, ...valid]);
      setUploadStatuses([]);
      if (valid.length === 1 && !title.trim() && pendingFiles.length === 0) {
        setTitle(valid[0].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
      }
    }
  };

  const handleUploadSubmit = async () => {
    if (pendingFiles.length === 0) {
      setError('Pick or drop at least one college document file first.');
      return;
    }
    setSubmitting(true);
    setError('');
    const results = [];
    let lastDoc = null;
    let indexedCount = 0;

    for (const file of pendingFiles) {
      try {
        const fd = new FormData();
        fd.append('file', file);
        if (pendingFiles.length === 1 && title.trim()) fd.append('title', title.trim());
        fd.append('category', category);
        fd.append('docType', docType);
        if (department.trim()) fd.append('department', department.trim());
        if (tags.trim()) fd.append('tags', tags.trim());

        const res = await api.uploadDoc(fd);
        lastDoc = res.document || lastDoc;
        if (!res.duplicate) indexedCount += 1;
        results.push({
          name: file.name,
          ok: true,
          note: res.duplicate
            ? 'Duplicate skipped (SHA-256)'
            : `${res.summary?.chunkCount || res.document?.chunkCount || 0} chunks indexed`,
        });
      } catch (err) {
        results.push({
          name: file.name,
          ok: false,
          note: err.message || 'Parse error',
        });
      }
    }

    setUploadStatuses(results);
    await onRefreshDocs();
    if (lastDoc?.chunks) {
      setInspectedDoc(lastDoc);
    } else if (lastDoc?.id) {
      await loadFullDoc(lastDoc.id);
    }
    pushToast({
      title: indexedCount > 0 ? `${indexedCount} doc${indexedCount > 1 ? 's' : ''} indexed` : 'Upload finished',
      detail: `${results.filter((r) => !r.ok).length} failed · ${results.length} processed`,
      tone: indexedCount > 0 ? 'accent' : 'default',
    });

    setPendingFiles([]);
    setTitle('');
    setTags('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    setSubmitting(false);
  };

  const handleManualSubmit = async () => {
    setSubmitting(true);
    setError('');
    try {
      const res = await api.addManualDoc({
        title: title.trim() || 'Campus Rule Entry',
        docType,
        category,
        department: department.trim() || 'Administration',
        tags,
        content: manualContent,
        fields: kvRows,
      });
      await onRefreshDocs();
      if (res.document?.chunks) {
        setInspectedDoc(res.document);
      }
      pushToast({
        title: res.duplicate ? 'Duplicate entry' : 'Structured doc saved',
        detail: `${res.document?.chunkCount || 0} chunks · #${res.document?.shortHash || ''}`,
        tone: 'accent',
      });
      setTitle('');
      setManualContent('');
      setTags('');
      setKvRows([{ key: '', value: '' }]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEditMeta = () => {
    if (!inspectedDoc) return;
    setMetaDraft({
      title: inspectedDoc.title || '',
      category: inspectedDoc.category || 'general',
      department: inspectedDoc.department || '',
      tags: (inspectedDoc.tags || []).join(', '),
    });
    setEditingMeta(true);
  };

  const handleSaveMeta = async (e) => {
    e.preventDefault();
    if (!inspectedDoc) return;
    try {
      const res = await api.updateDoc(inspectedDoc.id, metaDraft);
      setInspectedDoc(res.document);
      setEditingMeta(false);
      await onRefreshDocs();
      pushToast({
        title: 'Document updated',
        detail: `${res.document.title} (${res.document.category})`,
        tone: 'accent',
      });
    } catch (err) {
      pushToast({ title: 'Update failed', detail: err.message, tone: 'default' });
    }
  };

  const handleDelete = async (id, docTitle) => {
    try {
      await api.deleteDoc(id);
      await onRefreshDocs();
      pushToast({
        title: 'Removed document',
        detail: docTitle,
        tone: 'default',
      });
    } catch (err) {
      pushToast({ title: 'Delete failed', detail: err.message, tone: 'default' });
    }
  };

  const handleResetSamples = async () => {
    try {
      await api.resetSampleDocs();
      setInspectedDoc(null);
      await onRefreshDocs();
      pushToast({
        title: 'TIT Bhopal sample docs restored',
        detail: `${docs.length > 0 ? '22' : 'All'} TIT sample docs re-indexed`,
        tone: 'accent',
      });
    } catch (err) {
      pushToast({ title: 'Reset failed', detail: err.message, tone: 'default' });
    }
  };

  const filteredDocs = docs.filter((d) => {
    if (filterCat !== 'all' && d.category !== filterCat) return false;
    if (sourceFilter === 'sample' && !d.isSample) return false;
    if (sourceFilter === 'uploaded' && d.isSample) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        d.title.toLowerCase().includes(q) ||
        d.docType.toLowerCase().includes(q) ||
        d.sourceName.toLowerCase().includes(q) ||
        d.department.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const totalTokens = docs.reduce((s, d) => s + (d.estimatedTokens || 0), 0);
  const totalChunks = docs.reduce((s, d) => s + (d.chunkCount || 0), 0);

  return (
    <div className="h-full min-h-0 w-full max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-2.5 flex flex-col gap-2.5 overflow-hidden">
      {/* Compact Header + Workspace Pill Toggle */}
      <div className="shrink-0 bg-white border border-[#d6d5cb] rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="min-w-0">
            <h1 className="text-[19px] sm:text-[22px] font-medium tracking-[-0.025em] text-[#181816] leading-none">
              Knowledge Studio
            </h1>
            <p className="hidden md:block font-mono-tech text-[10px] text-[#75746c] mt-0.5">
              PDF · DOCX · XLSX · CSV · JSON · MD · TXT · OCR
            </p>
          </div>

          <div className="inline-flex bg-[#f6f5f0] border border-[#d6d5cb] rounded-full p-0.5">
            <button
              type="button"
              onClick={() => {
                setDocsViewMode('studio');
                setMobileInspect(false);
              }}
              className={`px-3.5 py-1 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
                docsViewMode === 'studio' && !mobileInspect ? 'bg-[#181816] text-white' : 'text-[#575750] hover:text-[#181816]'
              }`}
            >
              Upload
            </button>
            <button
              type="button"
              onClick={() => {
                setDocsViewMode('studio');
                setMobileInspect(true);
              }}
              className={`lg:hidden px-3 py-1 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
                docsViewMode === 'studio' && mobileInspect ? 'bg-[#181816] text-white' : 'text-[#575750] hover:text-[#181816]'
              }`}
            >
              Inspect
            </button>
            <button
              type="button"
              onClick={() => setDocsViewMode('library')}
              className={`px-3.5 py-1 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
                docsViewMode === 'library' ? 'bg-[#181816] text-white' : 'text-[#575750] hover:text-[#181816]'
              }`}
            >
              Library ({docs.length})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4 font-mono-tech text-[11px] text-[#575750]">
          <span>Docs: <strong className="text-[#181816]">{docs.length}</strong></span>
          <span>Chunks: <strong className="text-[#181816]">{totalChunks}</strong></span>
          <span className="hidden sm:inline">Tokens: <strong className="text-[#181816]">{totalTokens}</strong></span>
        </div>
      </div>

      {/* Split Panel Studio — locked full-height with independent pane scrolling */}
      <div
        className={`flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-hidden ${
          docsViewMode === 'studio' ? '' : 'hidden'
        }`}
      >
        {/* LEFT: Upload & Structured Builder */}
        <section
          className={`lg:col-span-7 h-full min-h-0 overflow-y-auto cd-panel p-4 sm:p-6 space-y-4 ${
            mobileInspect ? 'hidden lg:block' : ''
          }`}
        >
          {/* Mode pill toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[12px] text-[#75746c] mb-1.5">Input mode</p>
              <div className="inline-flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('upload');
                    setError('');
                  }}
                  className={`px-4 py-1.5 rounded-full text-[13px] font-medium border transition-colors cursor-pointer ${
                    mode === 'upload'
                      ? 'bg-[#181816] text-white border-[#181816]'
                      : 'bg-white text-[#181816] border-[#d6d5cb] hover:border-[#181816]'
                  }`}
                >
                  Upload file(s)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('manual');
                    setError('');
                  }}
                  className={`px-4 py-1.5 rounded-full text-[13px] font-medium border transition-colors cursor-pointer ${
                    mode === 'manual'
                      ? 'bg-[#181816] text-white border-[#181816]'
                      : 'bg-white text-[#181816] border-[#d6d5cb] hover:border-[#181816]'
                  }`}
                >
                  Structured fields / Paste
                </button>
              </div>
            </div>

            <span className="font-mono-tech text-[10.5px] text-[#75746c] px-2.5 py-1 rounded-full bg-white border border-[#d6d5cb]">
              SHA-256 DEDUPE ON
            </span>
          </div>

          {/* Metadata inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[12px] text-[#575750] mb-1.5">
                Document title {pendingFiles.length > 1 ? '(optional per-file)' : ''}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Semester 4 Exam Circular"
                className="cd-pill-input w-full px-4 py-2.5 text-[13.5px]"
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#575750] mb-1.5">Department / Office</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g. Controller of Exams"
                className="cd-pill-input w-full px-4 py-2.5 text-[13.5px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[12px] text-[#575750] mb-1.5">Document type</label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="cd-pill-input w-full px-4 py-2.5 text-[13.5px] cursor-pointer"
              >
                <option value="auto">Auto-detect structure</option>
                {(docTypes || []).map((dt) => (
                  <option key={dt} value={dt}>
                    {dt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] text-[#575750] mb-1.5">Tags (comma separated)</label>
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="e.g. 2026, odd-sem, btech"
                className="cd-pill-input w-full px-4 py-2.5 text-[13.5px]"
              />
            </div>
          </div>

          {/* Category pill selector */}
          <div>
            <label className="block text-[12px] text-[#575750] mb-2">Target category</label>
            <div className="flex flex-wrap gap-1.5">
              {DOC_CATEGORIES.map((cid) => (
                <button
                  key={cid}
                  type="button"
                  onClick={() => setCategory(cid)}
                  className={`px-3 py-1 rounded-full text-[12px] font-medium border transition-colors cursor-pointer ${
                    category === cid
                      ? 'bg-[#181816] text-white border-[#181816]'
                      : 'bg-white text-[#575750] border-[#d6d5cb] hover:border-[#181816] hover:text-[#181816]'
                  }`}
                >
                  {CATEGORY_LABELS[cid]?.en || cid}
                </button>
              ))}
            </div>
          </div>

          {mode === 'upload' ? (
            <div className="space-y-3">
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  handleFilesPick(e.dataTransfer.files);
                }}
                className={`block w-full rounded-[18px] border-[1.5px] border-dashed px-6 py-8 text-center transition-colors cursor-pointer ${
                  dragActive
                    ? 'bg-[#f4f2d1] border-[#181816]'
                    : pendingFiles.length > 0
                      ? 'bg-white border-[#181816]'
                      : 'bg-[#fcfcf9] border-[#c2c1b6] hover:border-[#181816]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  accept=".pdf,.docx,.xlsx,.xls,.csv,.tsv,.json,.md,.txt,.html,.htm,.xml,.yaml,.yml,.log,.rtf,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => handleFilesPick(e.target.files)}
                />
                <div className="w-11 h-11 rounded-full bg-[#ecebe4] border border-[#d6d5cb] mx-auto flex items-center justify-center mb-3">
                  <Upload className="w-5 h-5 text-[#181816]" />
                </div>
                <p className="text-[14px] font-medium text-[#181816]">
                  Drop one or more college docs here, or click to browse
                </p>
                <p className="font-mono-tech text-[11px] text-[#75746c] mt-1.5">
                  PDF · DOCX · XLSX · CSV · JSON · MD · TXT · HTML · PNG/JPG OCR (max 15MB each)
                </p>
              </label>

              {/* Queued files list */}
              {pendingFiles.length > 0 && (
                <div className="space-y-1.5">
                  {pendingFiles.map((file, idx) => (
                    <div
                      key={`${file.name}_${idx}`}
                      className="bg-white border border-[#d6d5cb] rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-[12.5px]"
                    >
                      <span className="truncate font-medium text-[#181816]">{file.name}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-tech text-[10.5px] text-[#75746c]">
                          {(file.size / 1024).toFixed(1)} KB
                        </span>
                        <button
                          type="button"
                          onClick={() => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-0.5 rounded-full hover:bg-[#fbe8e6] text-[#75746c] hover:text-[#8d2118] cursor-pointer"
                          aria-label={`Remove ${file.name}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Upload result status chips */}
              {uploadStatuses.length > 0 && (
                <div className="space-y-1.5">
                  {uploadStatuses.map((st, idx) => (
                    <div
                      key={`${st.name}_res_${idx}`}
                      className={`rounded-xl px-3.5 py-2 border flex items-center justify-between gap-2 text-[12px] ${
                        st.ok
                          ? 'bg-[#f4f2d1] border-[#c2b83e] text-[#181816]'
                          : 'bg-[#fbe8e6] border-[#c94b40] text-[#8d2118]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 font-medium truncate">
                        {st.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
                        {st.name}
                      </span>
                      <span className="font-mono-tech text-[10.5px] shrink-0">{st.note}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Structured Line Items (fixed immutable updates!) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-[12px] text-[#575750]">Structured facts / line items</label>
                  <button
                    type="button"
                    onClick={() => setKvRows((r) => [...r, { key: '', value: '' }])}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border border-[#d6d5cb] hover:border-[#181816] text-[12px] font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add line
                  </button>
                </div>
                <div className="space-y-2">
                  {kvRows.map((row, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={row.key}
                        onChange={(e) => {
                          const val = e.target.value;
                          setKvRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, key: val } : item))
                          );
                        }}
                        placeholder="Field (e.g. Exam Fee)"
                        className="cd-pill-input w-[38%] px-3.5 py-2 text-[13px]"
                      />
                      <input
                        type="text"
                        value={row.value}
                        onChange={(e) => {
                          const val = e.target.value;
                          setKvRows((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, value: val } : item))
                          );
                        }}
                        placeholder="Value (e.g. ₹1,800 per semester)"
                        className="cd-pill-input flex-1 px-3.5 py-2 text-[13px]"
                      />
                      <button
                        type="button"
                        onClick={() => setKvRows((r) => r.filter((_, i) => i !== idx))}
                        className="w-8 h-8 rounded-full bg-white border border-[#d6d5cb] hover:border-[#181816] flex items-center justify-center shrink-0 cursor-pointer"
                        aria-label="Remove line"
                      >
                        <X className="w-3.5 h-3.5 text-[#575750]" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[12px] text-[#575750] mb-1.5">
                  Freeform circular / rules text (EN, हिन्दी, or Hinglish)
                </label>
                <textarea
                  value={manualContent}
                  onChange={(e) => setManualContent(e.target.value)}
                  rows={5}
                  placeholder="Paste any notice, circular, WhatsApp message, table, or handbook section…"
                  className="w-full rounded-[16px] bg-white border border-[#d6d5cb] focus:border-[#181816] focus:outline-none p-4 text-[13.5px] leading-relaxed"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="px-4 py-2.5 rounded-xl bg-[#fbe8e6] border border-[#c94b40] text-[13px] text-[#8d2118]">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={mode === 'upload' ? handleUploadSubmit : handleManualSubmit}
            className="cd-btn-accent w-full py-3 text-[14px]"
          >
            {submitting
              ? 'Parsing & indexing chunks…'
              : mode === 'upload'
                ? pendingFiles.length > 1
                  ? `Parse & index ${pendingFiles.length} documents`
                  : 'Parse, chunk & index document'
                : 'Save structured doc to knowledge base'}
          </button>
        </section>

        {/* RIGHT: Exact-Field, Edit & Chunk/Raw Inspector */}
        <aside
          className={`lg:col-span-5 h-full min-h-0 flex-col overflow-y-auto cd-panel p-5 space-y-4 ${
            mobileInspect ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-[#181816]">
                Exact indexed fields & structure
              </h2>
              <p className="text-[12.5px] text-[#75746c] mt-0.5">
                Edit category, preview raw text, or jump directly into Chat.
              </p>
            </div>
            {inspectedDoc && !editingMeta && (
              <button
                type="button"
                onClick={handleStartEditMeta}
                className="p-2 rounded-full bg-white border border-[#d6d5cb] hover:border-[#181816] cursor-pointer shrink-0"
                title="Edit document metadata"
                aria-label="Edit document metadata"
              >
                <Pencil className="w-3.5 h-3.5 text-[#181816]" />
              </button>
            )}
          </div>

          {inspectedDoc ? (
            <div className="space-y-4">
              {editingMeta ? (
                <form onSubmit={handleSaveMeta} className="bg-white border-[1.5px] border-[#181816] rounded-2xl p-4 space-y-3">
                  <div>
                    <label className="block font-mono-tech text-[10px] uppercase text-[#75746c] mb-1">Title</label>
                    <input
                      value={metaDraft.title}
                      onChange={(e) => setMetaDraft((d) => ({ ...d, title: e.target.value }))}
                      className="cd-pill-input w-full px-3 py-1.5 text-[13px]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-mono-tech text-[10px] uppercase text-[#75746c] mb-1">Category</label>
                      <select
                        value={metaDraft.category}
                        onChange={(e) => setMetaDraft((d) => ({ ...d, category: e.target.value }))}
                        className="cd-pill-input w-full px-3 py-1.5 text-[12.5px] cursor-pointer"
                      >
                        {DOC_CATEGORIES.filter((c) => c !== 'auto').map((cid) => (
                          <option key={cid} value={cid}>
                            {CATEGORY_LABELS[cid]?.en || cid}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-mono-tech text-[10px] uppercase text-[#75746c] mb-1">Department</label>
                      <input
                        value={metaDraft.department}
                        onChange={(e) => setMetaDraft((d) => ({ ...d, department: e.target.value }))}
                        className="cd-pill-input w-full px-3 py-1.5 text-[12.5px]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-mono-tech text-[10px] uppercase text-[#75746c] mb-1">Tags</label>
                    <input
                      value={metaDraft.tags}
                      onChange={(e) => setMetaDraft((d) => ({ ...d, tags: e.target.value }))}
                      className="cd-pill-input w-full px-3 py-1.5 text-[12.5px]"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditingMeta(false)}
                      className="px-3.5 py-1.5 rounded-full border border-[#d6d5cb] text-[12px] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="cd-btn-accent px-4 py-1.5 text-[12px] inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Save
                    </button>
                  </div>
                </form>
              ) : (
                <div className="bg-white border border-[#d6d5cb] rounded-2xl overflow-hidden divide-y divide-[#ecebe4] text-[12.5px]">
                  {[
                    ['title', inspectedDoc.title],
                    ['docType', inspectedDoc.docType],
                    ['category', inspectedDoc.category],
                    ['format', `${inspectedDoc.sourceFormat?.toUpperCase()} (${inspectedDoc.extractionMethod})`],
                    ['language', inspectedDoc.language?.toUpperCase()],
                    ['chunks', `${inspectedDoc.chunkCount} chunks · ${inspectedDoc.estimatedTokens} tok`],
                    ['sha256', `0x${inspectedDoc.shortHash}`],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-3 px-4 py-2">
                      <span className="font-mono-tech text-[#75746c] shrink-0">{k}</span>
                      <span className="font-mono-tech text-[#181816] text-right truncate font-medium">
                        {v}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Direct Ask about this doc button */}
              <button
                type="button"
                onClick={() =>
                  onAskDoc?.(
                    `Summarize the key rules, dates, amounts, and contacts from "${inspectedDoc.title}".`,
                    inspectedDoc.category
                  )
                }
                className="cd-btn-dark w-full py-2.5 text-[13px] inline-flex items-center justify-center gap-2"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Ask chatbot about this doc
              </button>

              {/* Auto-extracted structured entities */}
              {(inspectedDoc.entities?.amounts?.length > 0 ||
                inspectedDoc.entities?.dates?.length > 0 ||
                inspectedDoc.entities?.emails?.length > 0) && (
                <div className="space-y-2">
                  <p className="font-mono-tech text-[10.5px] uppercase tracking-wider text-[#75746c]">
                    Extracted Entities
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(inspectedDoc.entities.amounts || []).slice(0, 5).map((a) => (
                      <span
                        key={a}
                        className="font-mono-tech text-[10.5px] px-2.5 py-0.5 rounded-full bg-[#f4f2d1] border border-[#c2b83e]"
                      >
                        {a}
                      </span>
                    ))}
                    {(inspectedDoc.entities.dates || []).slice(0, 4).map((d) => (
                      <span
                        key={d}
                        className="font-mono-tech text-[10.5px] px-2.5 py-0.5 rounded-full bg-white border border-[#d6d5cb]"
                      >
                        {d}
                      </span>
                    ))}
                    {(inspectedDoc.entities.emails || []).slice(0, 3).map((em) => (
                      <span
                        key={em}
                        className="font-mono-tech text-[10.5px] px-2.5 py-0.5 rounded-full bg-white border border-[#d6d5cb]"
                      >
                        {em}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Chunks vs Raw text toggle */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex bg-white border border-[#d6d5cb] rounded-full p-0.5">
                  <button
                    type="button"
                    onClick={() => setInspectorTab('chunks')}
                    className={`px-3 py-1 rounded-full font-mono-tech text-[10.5px] font-medium cursor-pointer ${
                      inspectorTab === 'chunks' ? 'bg-[#181816] text-white' : 'text-[#575750]'
                    }`}
                  >
                    Chunks ({inspectedDoc.chunks?.length || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorTab('raw')}
                    className={`px-3 py-1 rounded-full font-mono-tech text-[10.5px] font-medium cursor-pointer ${
                      inspectorTab === 'raw' ? 'bg-[#181816] text-white' : 'text-[#575750]'
                    }`}
                  >
                    Raw text
                  </button>
                </div>
              </div>

              {inspectorTab === 'chunks' ? (
                <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                  {(inspectedDoc.chunks || []).map((ch) => (
                    <div key={ch.chunkId} className="bg-white border border-[#d6d5cb] rounded-xl p-3">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[12px] font-semibold text-[#181816] truncate">
                          {ch.heading}
                        </span>
                        <span className="font-mono-tech text-[10px] text-[#75746c] shrink-0">
                          {ch.chunkId} · {ch.tokens} tok
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[#575750] line-clamp-3 leading-relaxed">
                        {ch.text}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <pre className="bg-white border border-[#d6d5cb] rounded-xl p-3.5 text-[11.5px] text-[#181816] font-mono-tech whitespace-pre-wrap break-words max-h-[250px] overflow-y-auto leading-relaxed">
                  {inspectedDoc.rawText}
                </pre>
              )}
            </div>
          ) : (
            <div className="bg-white border border-dashed border-[#c2c1b6] rounded-2xl p-8 text-center text-[13px] text-[#75746c]">
              Select any document below or upload a new file to inspect its parsed schema and chunks.
            </div>
          )}
        </aside>
      </div>

      {/* Indexed Knowledge Base Grid — full-height internal scroll pane */}
      <section
        className={`flex-1 min-h-0 flex flex-col gap-3 overflow-hidden cd-panel p-4 sm:p-5 ${
          docsViewMode === 'library' ? '' : 'hidden'
        }`}
      >
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[20px] font-light tracking-[-0.02em] text-[#181816] mr-2">
              Indexed College Documents
            </h2>
            <div className="inline-flex bg-white border border-[#d6d5cb] rounded-full p-0.5">
              {[
                { id: 'all', label: 'All' },
                { id: 'uploaded', label: 'Uploaded' },
                { id: 'sample', label: 'Sample' },
              ].map((sf) => (
                <button
                  key={sf.id}
                  type="button"
                  onClick={() => setSourceFilter(sf.id)}
                  className={`px-3 py-1 rounded-full text-[11.5px] font-medium cursor-pointer ${
                    sourceFilter === sf.id ? 'bg-[#181816] text-white' : 'text-[#575750]'
                  }`}
                >
                  {sf.label}
                </button>
              ))}
            </div>
            <select
              value={filterCat}
              onChange={(e) => setFilterCat(e.target.value)}
              className="cd-pill-input px-3 py-1.5 text-[12.5px] cursor-pointer"
            >
              <option value="all">All categories</option>
              {DOC_CATEGORIES.filter((c) => c !== 'auto').map((cid) => (
                <option key={cid} value={cid}>
                  {CATEGORY_LABELS[cid]?.en || cid}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#75746c] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search docs…"
                className="cd-pill-input pl-8 pr-4 py-1.5 text-[12.5px] w-[190px]"
              />
            </div>
            <button
              type="button"
              onClick={handleResetSamples}
              className="cd-btn-ghost px-3.5 py-1.5 text-[12px] inline-flex items-center gap-1.5"
              title="Restore starter sample documents"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset samples
            </button>
          </div>
        </div>

        {filteredDocs.length === 0 ? (
          <div className="cd-card p-8 text-center text-[13.5px] text-[#75746c]">
            No documents match your current filter.
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 content-start">
            {filteredDocs.map((d) => {
              const active = inspectedDoc?.id === d.id;
              return (
                <div
                  key={d.id}
                  onClick={() => {
                    loadFullDoc(d.id);
                    setDocsViewMode('studio');
                    setMobileInspect(true);
                  }}
                  className={`p-4 cursor-pointer transition-all ${
                    active ? 'cd-card-active' : 'cd-card hover:border-[#181816]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#ecebe4] border border-[#d6d5cb] flex items-center justify-center shrink-0">
                        <FormatIcon format={d.sourceFormat} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[13.5px] font-semibold text-[#181816] truncate">
                          {d.title}
                        </h3>
                        <p className="font-mono-tech text-[10px] text-[#75746c] truncate">
                          {d.docType} · #{d.shortHash}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(d.id, d.title);
                      }}
                      className="p-1.5 rounded-full text-[#75746c] hover:text-[#a3261d] hover:bg-[#fbe8e6] cursor-pointer shrink-0"
                      aria-label="Delete document"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <p className="text-[12px] text-[#575750] mt-3 line-clamp-2 leading-relaxed">
                    {d.preview}
                  </p>

                  <div className="mt-3 pt-2.5 border-t border-[#ecebe4] flex items-center justify-between gap-2 font-mono-tech text-[10px]">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full bg-[#181816] text-white uppercase">
                        {d.category}
                      </span>
                      {d.isSample && (
                        <span className="px-2 py-0.5 rounded-full bg-[#f4f2d1] border border-[#c2b83e] text-[#181816]">
                          SAMPLE
                        </span>
                      )}
                    </div>
                    <span className="text-[#75746c] flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-[#181816]" />
                      {d.chunkCount} ch · {d.estimatedTokens} tok
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
