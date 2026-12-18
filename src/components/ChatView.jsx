import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Square,
  Scale,
  ArrowDown,
  ShieldCheck,
  FileText,
  Copy,
  Check,
  Sparkles,
  RotateCcw,
  QrCode,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Database,
  Lock,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Paperclip,
  ThumbsUp,
  ThumbsDown,
  Pencil,
  RefreshCw,
  Download,
  History,
  Plus,
  Trash2,
  X,
  MessageSquare,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { LANG_OPTIONS, STARTER_PROMPTS, ROUTE_META, catLabel } from '../lib/i18n.js';
import RichAnswer from './RichAnswer.jsx';
import TitoMascot from './TitoMascot.jsx';
import ThinkingPanel from './ThinkingPanel.jsx';

const CHAT_CATEGORIES = [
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

const MAX_QUERY_CHARS = 1200;

function RouteBadge({ route }) {
  const meta = ROUTE_META[route] || { label: route || 'UNKNOWN', tone: 'neutral' };
  const cls =
    meta.tone === 'accent'
      ? 'bg-[#f4f2d1] border-[#c2b83e] text-[#181816]'
      : meta.tone === 'dark'
        ? 'bg-[#181816] border-[#181816] text-white'
        : meta.tone === 'danger'
          ? 'bg-[#fbe8e6] border-[#c94b40] text-[#8d2118]'
          : 'bg-[#f6f5f0] border-[#d6d5cb] text-[#575750]';

  return (
    <span className={`font-mono-tech text-[10px] font-semibold px-2 py-0.5 rounded-full border ${cls}`}>
      {meta.label}
    </span>
  );
}

function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function ChatView({
  student,
  threads,
  activeThreadId,
  messages,
  setMessages,
  onNewThread,
  onSelectThread,
  onRenameThread,
  onDeleteThread,
  pendingPrompt,
  onConsumePendingPrompt,
  metrics,
  onRefreshMetrics,
  onRefreshDocs,
  onOpenDocs,
  onOpenStudentGate,
  onJumpToPass,
  pushToast,
}) {
  const [input, setInput] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(student?.focusCategory || 'auto');
  const [selectedLang, setSelectedLang] = useState(student?.language || 'auto');
  const [preferredTier, setPreferredTier] = useState('auto'); // 'auto' | 'fast' | 'pro'
  const [useContext, setUseContext] = useState(true);
  const [strictDocMode, setStrictDocMode] = useState(true);
  const [outputTactics, setOutputTactics] = useState(true);
  const [showMath, setShowMath] = useState(false);
  const [openProofs, setOpenProofs] = useState({});
  const [highlightedRef, setHighlightedRef] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState(0);
  const [activeQueryText, setActiveQueryText] = useState('');
  const [uploadingInline, setUploadingInline] = useState(false);

  // Threads drawer & inline rename
  const [threadsOpen, setThreadsOpen] = useState(false);
  const [pipelineDrawerOpen, setPipelineDrawerOpen] = useState(false);
  const [renamingId, setRenamingId] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Edit user message
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editDraft, setEditDraft] = useState('');

  // Voice Input & Read Aloud
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState(null);
  const recognitionRef = useRef(null);

  // Smart scroll
  const streamRef = useRef(null);
  const endRef = useRef(null);
  const textareaRef = useRef(null);
  const attachRef = useRef(null);
  const abortRef = useRef(null);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const userScrolledUpRef = useRef(false);

  // Sync student preferences when edited in StudentGateModal
  useEffect(() => {
    setSelectedLang(student?.language || 'auto');
  }, [student?.language]);

  useEffect(() => {
    if (student?.focusCategory) {
      setSelectedCategory(student.focusCategory);
    }
  }, [student?.focusCategory]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }, [input]);

  // Cycle loading stages cleanly so students see real pipeline progress
  useEffect(() => {
    if (!loading) {
      setLoadingStage(0);
      return undefined;
    }
    const t1 = setTimeout(() => setLoadingStage(1), 220);
    const t2 = setTimeout(() => setLoadingStage(2), 540);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [loading]);

  // Cleanup speech synthesis & recognition on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      window.speechSynthesis?.cancel();
      recognitionRef.current?.stop?.();
    };
  }, []);

  // Smart scroll on new messages
  useEffect(() => {
    if (!userScrolledUpRef.current) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, loading]);

  // Consume quick prompt handed off from Overview or DocsView
  useEffect(() => {
    if (pendingPrompt?.text) {
      const { text, category } = pendingPrompt;
      onConsumePendingPrompt?.();
      if (category) setSelectedCategory(category);
      handleSend(text, { overrideCategory: category || null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt]);

  const handleStreamScroll = () => {
    const el = streamRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const away = distance > 90;
    userScrolledUpRef.current = away;
    setShowScrollDown(away);
  };

  const scrollToBottom = () => {
    userScrolledUpRef.current = false;
    setShowScrollDown(false);
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  };

  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant') || null;
  const activePipelineStep = loading
    ? loadingStage === 0
      ? 'guard'
      : loadingStage === 1
        ? 'retrieve'
        : 'synthesis'
    : lastAssistant?.trace?.pipelineStep || null;

  // Dynamic Tito Mascot Mood!
  const titoMood = loading
    ? 'thinking'
    : listening
      ? 'listening'
      : lastAssistant?.route === 'GUARDRAIL-BLOCK'
        ? 'guard'
        : lastAssistant?.isError
          ? 'error'
          : lastAssistant && messages.length > 0 && lastAssistant.apiCalled
            ? 'happy'
            : 'idle';

  const titoStatusLine = loading
    ? loadingStage === 0
      ? 'Checking guardrails & category…'
      : loadingStage === 1
        ? 'Scanning 22 TIT Bhopal docs…'
        : 'Writing your cited answer…'
    : listening
      ? 'Listening carefully… speak now!'
      : titoMood === 'guard'
        ? 'Shield up! Blocked unsafe or injection prompt.'
        : titoMood === 'error'
          ? 'Oops — hit a bump. Try Retry or attach a doc.'
          : titoMood === 'happy'
            ? 'Answered from TIT docs! Tap me for a campus tip.'
            : 'Online · ask anything about TIT Bhopal!';

  const starterLang = selectedLang === 'hi' ? 'hi' : selectedLang === 'hinglish' ? 'hinglish' : 'en';
  const starterItems = STARTER_PROMPTS[starterLang] || STARTER_PROMPTS.en;

  const handleSend = async (rawText, opts = {}) => {
    const {
      overrideCategory = null,
      overrideTier = null,
      forceFresh = false,
      baseMessages = null,
    } = opts;

    const query = String(rawText ?? input).trim();
    if (!query || loading) return;

    const sourceList = Array.isArray(baseMessages) ? baseMessages : messages;
    const usedCat = overrideCategory || selectedCategory;
    const usedTier = overrideTier || preferredTier;

    const userMsg = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: query,
      category: usedCat,
      language: selectedLang,
      timestamp: new Date().toISOString(),
    };

    const nextList = [...sourceList, userMsg];
    setMessages(nextList);
    if (!baseMessages) setInput('');
    setActiveQueryText(query);
    userScrolledUpRef.current = false;
    setLoading(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const historyPayload = useContext
        ? sourceList.slice(-4).map((m) => ({ role: m.role, content: m.content }))
        : [];

      const res = await api.sendChat(
        {
          message: query,
          studentName: student?.name || 'Student',
          rollNo: student?.rollNo || '',
          preferredLanguage: selectedLang,
          category: usedCat,
          preferredTier: usedTier,
          forceFresh,
          useContext,
          strictDocMode,
          outputTactics,
          history: historyPayload,
        },
        { signal: controller.signal }
      );

      const assistantMsg = {
        id: res.id || `a_${Date.now()}`,
        role: 'assistant',
        content: res.answer,
        promptText: query,
        category: res.category,
        language: res.language,
        route: res.route,
        model: res.model,
        apiCalled: res.apiCalled,
        confidence: res.confidence,
        citations: res.citations || [],
        followUps: res.followUps || [],
        suggestedCategories: res.suggestedCategories || [],
        suggestedQueries: res.suggestedQueries || [],
        escalationOffice: res.escalationOffice || null,
        feedback: null,
        metrics: res.metrics,
        trace: res.trace,
        timestamp: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantMsg]);
      if (showMath) {
        setOpenProofs((p) => ({ ...p, [assistantMsg.id]: true }));
      }
      onRefreshMetrics();

      if (res.route === 'GUARDRAIL-BLOCK') {
        pushToast({
          title: 'Guardrail intercepted prompt',
          detail: '0 Groq tokens spent · logged in Watchtower',
          tone: 'default',
        });
      } else if (res.route === 'CACHE-HIT') {
        pushToast({
          title: 'Instant cache hit',
          detail: `${res.metrics?.latencyMs || 1}ms · 0 API tokens spent`,
          tone: 'accent',
        });
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        setMessages((prev) => [
          ...prev,
          {
            id: `stop_${Date.now()}`,
            role: 'assistant',
            content: 'Generation cancelled. You can edit your prompt or send a follow-up.',
            promptText: query,
            route: 'CANCELLED',
            isError: true,
            category: usedCat,
            language: selectedLang,
            citations: [],
            metrics: { promptTokens: 0, completionTokens: 0, savingsPct: 100, latencyMs: 0 },
            trace: { pipelineStep: 'fallback', triageReason: 'Cancelled by user' },
            timestamp: new Date().toISOString(),
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: 'assistant',
            content: `Could not reach the desk: ${err.message}`,
            promptText: query,
            route: 'EXTRACTIVE-FALLBACK',
            isError: true,
            category: usedCat,
            language: selectedLang,
            citations: [],
            metrics: { promptTokens: 0, completionTokens: 0, savingsPct: 100, latencyMs: 0 },
            trace: { pipelineStep: 'fallback', triageReason: err.message },
            timestamp: new Date().toISOString(),
          },
        ]);
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
      textareaRef.current?.focus();
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleRegenerate = (assistantIdx, opts = {}) => {
    if (loading) return;
    const prevUser = messages
      .slice(0, assistantIdx)
      .reverse()
      .find((m) => m.role === 'user');
    if (!prevUser) return;
    const priorHistory = messages.slice(0, messages.lastIndexOf(prevUser));
    handleSend(prevUser.content, {
      baseMessages: priorHistory,
      overrideCategory: opts.overrideCategory || prevUser.category || selectedCategory,
      overrideTier: opts.overrideTier || preferredTier,
      forceFresh: true,
    });
  };

  const handleSaveEdit = (msgIdx) => {
    const cleaned = editDraft.trim();
    if (!cleaned || loading) return;
    setEditingMsgId(null);
    setEditDraft('');
    const priorHistory = messages.slice(0, msgIdx);
    handleSend(cleaned, { baseMessages: priorHistory });
  };

  const handleInlineAttach = async (file) => {
    if (!file) return;
    setUploadingInline(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', selectedCategory);
      const res = await api.uploadDoc(fd);
      await onRefreshDocs?.();
      const docTitle = res.summary?.title || res.document?.title || file.name;
      const docCat = res.summary?.category || res.document?.category || selectedCategory;
      pushToast({
        title: res.duplicate ? 'Doc already in KB' : 'Doc attached & indexed',
        detail: `${docTitle} (${res.summary?.chunkCount || res.document?.chunkCount || 0} chunks)`,
        tone: 'accent',
      });
      if (docCat && docCat !== 'general') setSelectedCategory(docCat);
      setInput((prev) =>
        prev.trim()
          ? prev
          : `Summarize the key rules, dates, and fees from "${docTitle}".`
      );
      textareaRef.current?.focus();
    } catch (err) {
      pushToast({ title: 'Attachment failed', detail: err.message, tone: 'default' });
    } finally {
      setUploadingInline(false);
      if (attachRef.current) attachRef.current.value = '';
    }
  };

  const toggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop?.();
      setListening(false);
      return;
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      pushToast({
        title: 'Voice input unsupported',
        detail: 'Use Chrome or Edge for speech-to-text input.',
        tone: 'default',
      });
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = selectedLang === 'hi' ? 'hi-IN' : 'en-IN';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      const base = input.trim();

      rec.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i += 1) {
          transcript += event.results[i][0].transcript;
        }
        setInput(base ? `${base} ${transcript}` : transcript);
      };
      rec.onerror = () => {
        setListening(false);
        pushToast({ title: 'Mic error', detail: 'Check microphone permission.', tone: 'default' });
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const toggleSpeak = (msg) => {
    if (!window.speechSynthesis) {
      pushToast({ title: 'Audio unavailable', detail: 'Browser TTS is not supported.', tone: 'default' });
      return;
    }
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const plain = String(msg.content || '')
      .replace(/\[C\d+\]/g, '')
      .replace(/\*\*/g, '')
      .replace(/[#`]/g, '');
    const utter = new SpeechSynthesisUtterance(plain);
    utter.lang = msg.language === 'hi' ? 'hi-IN' : 'en-IN';
    utter.rate = 1.02;
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  const handleFeedback = async (msg, rating) => {
    const next = msg.feedback === rating ? null : rating;
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, feedback: next } : m))
    );
    try {
      await api.sendFeedback({ id: msg.id, rating: next });
      onRefreshMetrics();
      if (next === 'up') {
        pushToast({ title: 'Feedback saved', detail: 'Marked helpful in Watchtower', tone: 'accent' });
      } else if (next === 'down') {
        pushToast({
          title: 'Feedback logged',
          detail: 'Try "Detailed 120B" or attach the latest circular.',
          tone: 'default',
        });
      }
    } catch {
      // local state still updated
    }
  };

  const handleCitationClick = (msgId, ref) => {
    setOpenProofs((prev) => ({ ...prev, [msgId]: true }));
    setHighlightedRef((prev) => ({ ...prev, [msgId]: ref }));
    setTimeout(() => {
      const target = document.getElementById(`cite-${msgId}-${ref}`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
    setTimeout(() => {
      setHighlightedRef((prev) => ({ ...prev, [msgId]: null }));
    }, 1800);
  };

  const handleCopy = (id, text) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleExportChat = () => {
    if (messages.length === 0) return;
    const activeThread = threads.find((t) => t.id === activeThreadId);
    const lines = [
      `# chalkdesk Transcript — ${activeThread?.title || 'Student Chat'}`,
      `Student: ${student?.name || 'Student'}${student?.rollNo ? ` (${student.rollNo})` : ''}`,
      `Exported: ${new Date().toLocaleString()}`,
      '',
      '---',
      '',
    ];
    for (const m of messages) {
      lines.push(`### ${m.role === 'user' ? student?.name || 'Student' : 'chalkdesk'} (${m.category || 'general'} · ${m.language || 'en'})`);
      lines.push(m.content);
      if (m.citations?.length) {
        lines.push('\nSources: ' + m.citations.map((c) => `[${c.ref}] ${c.docTitle} (${c.heading})`).join('; '));
      }
      lines.push('');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chalkdesk-${(activeThread?.title || 'chat').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}.md`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ title: 'Transcript exported', detail: 'Downloaded Markdown file', tone: 'accent' });
  };

  const toggleProof = (id) => {
    setOpenProofs((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const sessionSaved = messages
    .filter((m) => m.role === 'assistant' && m.metrics)
    .reduce((s, m) => s + (m.metrics.tokensSaved || 0), 0);
  const sessionPrompt = messages
    .filter((m) => m.role === 'assistant' && m.metrics)
    .reduce((s, m) => s + (m.metrics.promptTokens || 0), 0);
  const sessionQueries = messages.filter((m) => m.role === 'user').length;
  const sessionSavingsPct =
    sessionSaved + sessionPrompt > 0
      ? Math.round((sessionSaved / (sessionSaved + sessionPrompt)) * 100)
      : metrics?.savingsPct || 0;

  const overCharLimit = input.length > MAX_QUERY_CHARS;
  const nearCharLimit = input.length >= 1000 && !overCharLimit;

  const activeThreadTitle =
    threads.find((t) => t.id === activeThreadId)?.title || 'New conversation';

  return (
    <div className="h-full min-h-0 w-full max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-2.5 flex flex-col gap-2.5 overflow-hidden">
      {/* Compact Unified Top Action + Tito Status + Stats Bar */}
      <div className="shrink-0 bg-white border border-[#d6d5cb] rounded-2xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <TitoMascot mood={titoMood} size={36} showTipOnClick className="shrink-0" />
          <div className="min-w-0 hidden sm:block mr-1">
            <p className="text-[13.5px] font-semibold text-[#181816] leading-tight truncate">
              Tito · {student?.name?.split(' ')[0] || 'Student'}
            </p>
            <p className="font-mono-tech text-[10px] text-[#75746c] truncate max-w-[200px]">
              {titoStatusLine}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setThreadsOpen((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-medium border transition-colors cursor-pointer shrink-0 ${
              threadsOpen
                ? 'bg-[#181816] text-white border-[#181816]'
                : 'bg-[#f6f5f0] text-[#181816] border-[#d6d5cb] hover:border-[#181816]'
            }`}
          >
            <History className="w-3 h-3" />
            <span className="hidden md:inline">Chats</span> ({threads.length})
          </button>
          <button
            type="button"
            onClick={() => {
              onNewThread?.();
              setEditingMsgId(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#dcd455] border border-[#181816] text-[12px] font-semibold text-[#181816] cursor-pointer hover:bg-[#cfc641] shrink-0"
          >
            <Plus className="w-3 h-3" />
            New
          </button>
          <button
            type="button"
            onClick={onOpenDocs}
            className="hidden sm:inline-flex px-2.5 py-1 rounded-full bg-[#f6f5f0] border border-[#d6d5cb] hover:border-[#181816] text-[12px] font-medium text-[#181816] cursor-pointer transition-colors shrink-0"
          >
            + Doc
          </button>
          {messages.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportChat}
                className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#d6d5cb] hover:border-[#181816] text-[11.5px] text-[#181816] cursor-pointer shrink-0"
                title="Download chat as Markdown"
              >
                <Download className="w-3 h-3" />
                Export
              </button>
              <button
                type="button"
                onClick={() => setMessages([])}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11.5px] text-[#575750] hover:text-[#181816] cursor-pointer shrink-0"
                title="Clear current conversation"
              >
                <RotateCcw className="w-3 h-3" />
                <span className="hidden lg:inline">Clear</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <div className="hidden xl:flex items-center gap-3 font-mono-tech text-[11px] text-[#575750] pr-2 border-r border-[#e3e2d9]">
            <span>Q: <strong className="text-[#181816]">{sessionQueries}</strong></span>
            <span>Tok: <strong className="text-[#181816]">{sessionPrompt}</strong></span>
            <span>Saved: <strong className="text-[#181816]">{sessionSavingsPct}%</strong></span>
          </div>
          <button
            type="button"
            onClick={() => setShowMath((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium border transition-all cursor-pointer ${
              showMath
                ? 'bg-[#181816] text-white border-[#181816]'
                : 'bg-white text-[#181816] border-[#d6d5cb] hover:border-[#181816]'
            }`}
          >
            <Scale className="w-3 h-3" />
            <span className="hidden sm:inline">Math</span>
          </button>
          <button
            type="button"
            onClick={() => setPipelineDrawerOpen((v) => !v)}
            className={`lg:hidden inline-flex items-center gap-1 px-3 py-1 rounded-full text-[12px] font-medium border cursor-pointer ${
              pipelineDrawerOpen
                ? 'bg-[#181816] text-white border-[#181816]'
                : 'bg-[#f6f5f0] text-[#181816] border-[#d6d5cb]'
            }`}
          >
            <ShieldCheck className="w-3 h-3" />
            Rail
          </button>
        </div>
      </div>

      {/* Collapsible Saved Chat Threads Bar */}
      {threadsOpen && (
        <div className="shrink-0 max-h-[168px] overflow-y-auto cd-panel p-3 animate-fade-up">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="font-mono-tech text-[11px] uppercase tracking-wider text-[#575750]">
              Saved Conversations (Local Browser)
            </span>
            <button
              type="button"
              onClick={() => setThreadsOpen(false)}
              className="p-1 rounded-full hover:bg-white cursor-pointer"
              aria-label="Close threads list"
            >
              <X className="w-4 h-4 text-[#575750]" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {threads.map((t) => {
              const active = t.id === activeThreadId;
              const isRenaming = renamingId === t.id;
              return (
                <div
                  key={t.id}
                  onClick={() => {
                    if (!isRenaming) {
                      onSelectThread?.(t.id);
                      setThreadsOpen(false);
                    }
                  }}
                  className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-start justify-between gap-2 ${
                    active
                      ? 'bg-white border-[#181816] shadow-[2px_2px_0_#181816]'
                      : 'bg-[#fcfcf9] border-[#d6d5cb] hover:border-[#181816]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    {isRenaming ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (renameDraft.trim()) onRenameThread?.(t.id, renameDraft.trim());
                          setRenamingId(null);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1"
                      >
                        <input
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          className="cd-pill-input px-2.5 py-1 text-[12px] w-full"
                          maxLength={48}
                        />
                        <button
                          type="submit"
                          className="p-1 rounded-full bg-[#dcd455] border border-[#181816] cursor-pointer"
                          aria-label="Save name"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      </form>
                    ) : (
                      <>
                        <p className="text-[13px] font-semibold text-[#181816] truncate flex items-center gap-1.5">
                          <MessageSquare className="w-3 h-3 shrink-0 text-[#75746c]" />
                          {t.title}
                        </p>
                        <p className="font-mono-tech text-[10px] text-[#75746c] mt-0.5">
                          {t.messages?.length || 0} msgs · {formatTime(t.updatedAt)}
                        </p>
                      </>
                    )}
                  </div>
                  {!isRenaming && (
                    <div
                      className="flex items-center gap-0.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(t.id);
                          setRenameDraft(t.title);
                        }}
                        className="p-1 rounded-full text-[#75746c] hover:text-[#181816] hover:bg-[#ecebe4] cursor-pointer"
                        title="Rename chat"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteThread?.(t.id)}
                        className="p-1 rounded-full text-[#75746c] hover:text-[#a3261d] hover:bg-[#fbe8e6] cursor-pointer"
                        title="Delete chat"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main 2-column full-height locked layout */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-hidden">
        {/* LEFT: Chat workspace */}
        <div className="lg:col-span-8 h-full min-h-0 flex flex-col gap-2.5 overflow-hidden">
          {/* Controls bar: Language + Model Tier + Category Chips */}
          <div className="shrink-0 cd-panel px-3.5 py-2.5 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-mono-tech text-[10.5px] uppercase tracking-wider text-[#75746c] mr-1">
                  Lang
                </span>
                {LANG_OPTIONS.map((opt) => {
                  const active = selectedLang === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedLang(opt.id)}
                      className={`px-3 py-1 rounded-full text-[12px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#181816] text-white border-[#181816]'
                          : 'bg-white text-[#575750] border-[#d6d5cb] hover:border-[#181816] hover:text-[#181816]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Model Tier Selector */}
              <div className="flex items-center gap-1 bg-white border border-[#d6d5cb] rounded-full p-0.5">
                {[
                  { id: 'auto', label: 'Auto' },
                  { id: 'fast', label: '27B Fast' },
                  { id: 'pro', label: '120B Deep' },
                ].map((tier) => (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setPreferredTier(tier.id)}
                    className={`px-2.5 py-1 rounded-full font-mono-tech text-[10.5px] font-medium transition-colors cursor-pointer ${
                      preferredTier === tier.id
                        ? 'bg-[#181816] text-[#dcd455]'
                        : 'text-[#575750] hover:text-[#181816]'
                    }`}
                  >
                    {tier.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {CHAT_CATEGORIES.map((cid) => {
                const active = selectedCategory === cid;
                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => setSelectedCategory(cid)}
                    className={`px-3 py-1 rounded-full text-[12px] font-medium border whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#dcd455] text-[#181816] border-[#181816] font-semibold'
                        : 'bg-white text-[#575750] border-[#d6d5cb] hover:border-[#181816] hover:text-[#181816]'
                    }`}
                  >
                    {catLabel(cid, selectedLang)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Messages canvas with internal scroll (zero whole-page scroll!) */}
          <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
            <div
              ref={streamRef}
              onScroll={handleStreamScroll}
              className="cd-panel flex-1 min-h-0 p-4 sm:p-5 overflow-y-auto flex flex-col gap-4"
            >
              {messages.length === 0 ? (
                <div className="my-auto py-4 animate-fade-up">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 mb-4">
                    <TitoMascot mood="happy" size={72} showTipOnClick className="shrink-0" />
                    <div>
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f4f2d1] border border-[#c2b83e] font-mono-tech text-[10.5px] text-[#181816] mb-2">
                        <Sparkles className="w-3 h-3" />
                        TITO ONLINE · {metrics?.documentsCount ?? 22} TIT BHOPAL DOCS INDEXED
                      </div>
                      <h2 className="text-[22px] sm:text-[26px] font-light tracking-[-0.025em] text-[#181816]">
                        {selectedLang === 'hi'
                          ? `${student?.name?.split(' ')[0] || 'छात्र'}, TIT भोपाल के बारे में क्या पूछना है?`
                          : selectedLang === 'hinglish'
                            ? `Bolo ${student?.name?.split(' ')[0] || 'yaar'}, TIT Bhopal ke baare mein kya jaanna hai?`
                            : `What can Tito look up at TIT Bhopal, ${student?.name?.split(' ')[0] || 'Student'}?`}
                      </h2>
                    </div>
                  </div>
                  <p className="text-[13px] text-[#575750] mt-1 max-w-[56ch]">
                    RGPV exams, fees, Bhopal bus routes, hostel mess menu, MMVY scholarships, placements, uniforms, clubs & uploaded notices — in English, हिन्दी, or Hinglish.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-5">
                    {starterItems.map((item) => (
                      <button
                        key={item.text}
                        type="button"
                        onClick={() => handleSend(item.text, { overrideCategory: item.category })}
                        className="text-left cd-card cd-lift p-3.5 cursor-pointer group"
                      >
                        <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#75746c] block mb-1">
                          {item.category}
                        </span>
                        <span className="text-[13px] text-[#181816] font-medium leading-snug group-hover:underline underline-offset-2">
                          {item.text}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  if (msg.role === 'user') {
                    const isEditing = editingMsgId === msg.id;
                    return (
                      <div key={msg.id} className="flex justify-end animate-fade-up group">
                        <div className="max-w-[88%] sm:max-w-[78%] flex flex-col items-end gap-1">
                          {isEditing ? (
                            <div className="w-full min-w-[260px] sm:min-w-[360px] cd-card-brutal bg-white p-3 space-y-2">
                              <textarea
                                autoFocus
                                value={editDraft}
                                onChange={(e) => setEditDraft(e.target.value)}
                                rows={2}
                                className="w-full text-[14px] text-[#181816] bg-transparent focus:outline-none resize-none"
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    handleSaveEdit(idx);
                                  } else if (e.key === 'Escape') {
                                    setEditingMsgId(null);
                                  }
                                }}
                              />
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingMsgId(null)}
                                  className="px-3 py-1 rounded-full border border-[#d6d5cb] text-[11.5px] cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveEdit(idx)}
                                  className="cd-btn-accent px-3.5 py-1 text-[11.5px]"
                                >
                                  Update & resend
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="bg-[#181816] text-white rounded-[20px] rounded-br-[6px] px-4 py-3">
                                <p className="text-[14px] leading-relaxed whitespace-pre-wrap break-words">
                                  {msg.content}
                                </p>
                                <div className="mt-1.5 flex items-center justify-end gap-2 font-mono-tech text-[10px] text-[#b8b7ae]">
                                  <span>{student?.name?.split(' ')[0] || 'Student'}</span>
                                  <span>·</span>
                                  <span>{msg.category}</span>
                                  {msg.timestamp && (
                                    <>
                                      <span>·</span>
                                      <span>{formatTime(msg.timestamp)}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(msg.id);
                                  setEditDraft(msg.content);
                                }}
                                disabled={loading}
                                className="opacity-60 sm:opacity-0 group-hover:opacity-100 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-mono-tech text-[#575750] hover:text-[#181816] hover:bg-white transition-opacity cursor-pointer"
                                title="Edit and resend this message"
                              >
                                <Pencil className="w-2.5 h-2.5" />
                                Edit
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  }

                  const proofOpen = Boolean(openProofs[msg.id] || showMath);
                  const confPct =
                    typeof msg.confidence === 'number' ? Math.round(msg.confidence * 100) : null;
                  const wasAutoRouted =
                    msg.trace?.categorySource === 'local-keyword-router' &&
                    msg.category &&
                    msg.category !== 'general';

                  return (
                    <div key={msg.id} className="flex items-start gap-2.5 justify-start animate-fade-up">
                      <TitoMascot
                        mood={msg.route === 'GUARDRAIL-BLOCK' ? 'guard' : msg.isError ? 'error' : 'idle'}
                        size={36}
                        trackCursor={false}
                        interactive={false}
                        className="shrink-0 mt-1.5 hidden sm:inline-flex"
                      />
                      <div className="w-full max-w-[96%] sm:max-w-[92%] cd-card-active p-4 sm:p-5">
                        {/* Header metadata strip */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#ecebe4]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <RouteBadge route={msg.route} />
                            <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded-full bg-[#f6f5f0] border border-[#d6d5cb] text-[#181816] uppercase">
                              {msg.category || 'general'}
                            </span>
                            {wasAutoRouted && selectedCategory !== msg.category && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCategory(msg.category);
                                  pushToast({
                                    title: `Category locked: ${catLabel(msg.category, selectedLang)}`,
                                    detail: 'Next questions will pre-filter to this bucket',
                                    tone: 'accent',
                                  });
                                }}
                                className="font-mono-tech text-[9.5px] px-2 py-0.5 rounded-full bg-[#f4f2d1] hover:bg-[#dcd455] border border-[#c2b83e] text-[#181816] cursor-pointer"
                                title="Lock future queries to this category"
                              >
                                Lock {msg.category}
                              </button>
                            )}
                            <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded-full bg-[#f6f5f0] border border-[#d6d5cb] text-[#575750] uppercase">
                              {msg.language || 'en'}
                            </span>
                            {confPct !== null && confPct > 0 && (
                              <span className="font-mono-tech text-[10px] text-[#575750]">
                                {confPct}% match
                              </span>
                            )}
                          </div>

                          {/* Assistant message actions */}
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => toggleSpeak(msg)}
                              className={`p-1.5 rounded-full cursor-pointer transition-colors ${
                                speakingId === msg.id
                                  ? 'bg-[#dcd455] text-[#181816]'
                                  : 'hover:bg-[#f6f5f0] text-[#575750] hover:text-[#181816]'
                              }`}
                              title={speakingId === msg.id ? 'Stop reading' : 'Read aloud'}
                              aria-label="Read answer aloud"
                            >
                              {speakingId === msg.id ? (
                                <VolumeX className="w-3.5 h-3.5" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="p-1.5 rounded-full hover:bg-[#f6f5f0] text-[#575750] hover:text-[#181816] cursor-pointer"
                              title="Copy answer"
                              aria-label="Copy answer"
                            >
                              {copiedId === msg.id ? (
                                <Check className="w-3.5 h-3.5 text-[#181816]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRegenerate(idx, { overrideTier: 'auto' })}
                              disabled={loading}
                              className="p-1.5 rounded-full hover:bg-[#f6f5f0] text-[#575750] hover:text-[#181816] cursor-pointer disabled:opacity-40"
                              title="Regenerate fresh (bypass cache)"
                              aria-label="Regenerate answer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                            {(msg.route === 'OUT-OF-DOCS' || msg.escalationOffice) && (
                              <button
                                type="button"
                                onClick={() => onJumpToPass(msg.category, msg.promptText || msg.content)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f4f2d1] border border-[#181816] font-mono-tech text-[10px] font-semibold cursor-pointer"
                                title="Create printable Helpdesk Pass"
                              >
                                <QrCode className="w-3 h-3" />
                                Pass
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Rich Markdown + Clickable [C#] Citations */}
                        <RichAnswer
                          text={msg.content}
                          onCitationClick={(ref) => handleCitationClick(msg.id, ref)}
                        />

                        {/* Error retry bar */}
                        {msg.isError && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleRegenerate(idx)}
                              className="cd-btn-accent px-4 py-1.5 text-[12px] inline-flex items-center gap-1.5"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Retry query
                            </button>
                          </div>
                        )}

                        {/* Clarification / Suggested Queries */}
                        {msg.suggestedQueries?.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {msg.suggestedQueries.map((sq) => (
                              <button
                                key={sq}
                                type="button"
                                onClick={() => handleSend(sq)}
                                className="px-3 py-1.5 rounded-full bg-[#f4f2d1] border border-[#181816] text-[12px] font-medium text-[#181816] hover:bg-[#dcd455] cursor-pointer"
                              >
                                {sq}
                              </button>
                            ))}
                          </div>
                        )}

                        {msg.suggestedCategories?.length > 0 && !msg.suggestedQueries?.length && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {msg.suggestedCategories.map((cid) => (
                              <button
                                key={cid}
                                type="button"
                                onClick={() => {
                                  setSelectedCategory(cid);
                                  textareaRef.current?.focus();
                                }}
                                className="px-3 py-1 rounded-full bg-[#f6f5f0] border border-[#d6d5cb] hover:border-[#181816] text-[12px] font-medium text-[#181816] cursor-pointer"
                              >
                                Focus: {catLabel(cid, selectedLang)}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Fallback notice */}
                        {msg.trace?.fallbackReason && !msg.isError && (
                          <div className="mt-3 px-3 py-2 rounded-xl bg-[#f6f5f0] border border-dashed border-[#b5b4ac] flex items-center gap-2 text-[12px] text-[#575750]">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>{msg.trace.fallbackReason}</span>
                          </div>
                        )}

                        {/* Footer: token metrics + Feedback + Detailed 120B + Proof toggle */}
                        <div className="mt-3.5 pt-2.5 border-t border-[#ecebe4] flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <div className="font-mono-tech text-[10.5px] text-[#75746c] flex flex-wrap items-center gap-x-2.5 gap-y-1">
                              <span>in: {msg.metrics?.promptTokens ?? 0}</span>
                              <span>out: {msg.metrics?.completionTokens ?? 0}</span>
                              <span className="text-[#181816] font-semibold">
                                saved {msg.metrics?.savingsPct ?? 0}%
                              </span>
                              <span>{msg.metrics?.latencyMs ?? 0}ms</span>
                            </div>

                            {!msg.isError && (
                              <div className="flex items-center gap-0.5 pl-1 border-l border-[#e3e2d9]">
                                <button
                                  type="button"
                                  onClick={() => handleFeedback(msg, 'up')}
                                  className={`p-1 rounded-full cursor-pointer transition-colors ${
                                    msg.feedback === 'up'
                                      ? 'bg-[#dcd455] text-[#181816]'
                                      : 'text-[#75746c] hover:text-[#181816] hover:bg-[#f6f5f0]'
                                  }`}
                                  title="Helpful"
                                  aria-label="Thumbs up"
                                >
                                  <ThumbsUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleFeedback(msg, 'down')}
                                  className={`p-1 rounded-full cursor-pointer transition-colors ${
                                    msg.feedback === 'down'
                                      ? 'bg-[#fbe8e6] text-[#8d2118]'
                                      : 'text-[#75746c] hover:text-[#8d2118] hover:bg-[#fbe8e6]'
                                  }`}
                                  title="Not helpful"
                                  aria-label="Thumbs down"
                                >
                                  <ThumbsDown className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-3">
                            {msg.citations?.length > 0 && msg.route === 'FAST-QWEN' && (
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => handleRegenerate(idx, { overrideTier: 'pro' })}
                                className="font-mono-tech text-[10px] text-[#575750] hover:text-[#181816] underline underline-offset-2 cursor-pointer"
                              >
                                Deeper 120B
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => toggleProof(msg.id)}
                              className="inline-flex items-center gap-1 font-mono-tech text-[10.5px] font-semibold text-[#181816] hover:underline underline-offset-2 cursor-pointer"
                            >
                              {msg.citations?.length > 0
                                ? `${msg.citations.length} cited chunks`
                                : 'routing trace'}
                              {proofOpen ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Expandable Proof & Token Math Drawer */}
                        {proofOpen && (
                          <div className="mt-3 pt-3 border-t border-dashed border-[#d6d5cb] space-y-2.5">
                            <div className="font-mono-tech text-[10.5px] text-[#575750] bg-[#f6f5f0] border border-[#d6d5cb] rounded-xl p-3 space-y-1">
                              <div>
                                <strong className="text-[#181816]">router:</strong>{' '}
                                {msg.trace?.triageReason || 'Standard pipeline'}
                              </div>
                              <div>
                                <strong className="text-[#181816]">model:</strong> {msg.model || 'local'} ·{' '}
                                <strong className="text-[#181816]">lang-src:</strong> {msg.trace?.langSource || 'auto'}
                              </div>
                              {msg.trace?.expandedTerms?.length > 0 && (
                                <div>
                                  <strong className="text-[#181816]">cross-lingual expansion:</strong>{' '}
                                  {msg.trace.expandedTerms.join(', ')}
                                </div>
                              )}
                              <div>
                                <strong className="text-[#181816]">naive full-KB:</strong>{' '}
                                {msg.metrics?.naiveTokens ?? 0} tok → <strong className="text-[#181816]">sent:</strong>{' '}
                                {msg.metrics?.promptTokens ?? 0} tok
                              </div>
                            </div>

                            {msg.citations?.length > 0 && (
                              <div className="space-y-2">
                                {msg.citations.map((c) => {
                                  const isHl = highlightedRef[msg.id] === c.ref;
                                  return (
                                    <div
                                      key={`${c.docId}_${c.chunkId}`}
                                      id={`cite-${msg.id}-${c.ref}`}
                                      className={`border rounded-xl p-3 transition-colors ${
                                        isHl
                                          ? 'border-[#181816] animate-highlight-pulse'
                                          : 'bg-white border-[#d6d5cb]'
                                      }`}
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                                        <span className="text-[12px] font-semibold text-[#181816]">
                                          <span className="font-mono-tech text-[10.5px] px-1.5 py-0.5 rounded bg-[#f4f2d1] border border-[#c2b83e] mr-1.5">
                                            {c.ref}
                                          </span>
                                          {c.docTitle} — {c.heading}
                                        </span>
                                        <span className="font-mono-tech text-[10px] text-[#75746c]">
                                          score {c.score} · {c.tokens} tok · #{c.docHash}
                                        </span>
                                      </div>
                                      <p className="text-[12px] text-[#575750] leading-relaxed whitespace-pre-line">
                                        {c.excerpt}
                                        {c.excerpt.length >= 318 ? '…' : ''}
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Quick follow-up chips */}
                        {msg.followUps?.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {msg.followUps.slice(0, 3).map((fq) => (
                              <button
                                key={fq}
                                type="button"
                                onClick={() => handleSend(fq, { overrideCategory: msg.category })}
                                className="px-3 py-1 rounded-full bg-white border border-[#d6d5cb] hover:border-[#181816] text-[11.5px] text-[#575750] hover:text-[#181816] transition-colors cursor-pointer"
                              >
                                {fq}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}

              {loading && (
                <ThinkingPanel
                  stage={loadingStage}
                  preferredTier={preferredTier}
                  language={selectedLang}
                  category={selectedCategory}
                  queryPreview={activeQueryText}
                />
              )}
              <div ref={endRef} />
            </div>

            {/* Floating scroll-to-bottom button */}
            {showScrollDown && (
              <button
                type="button"
                onClick={scrollToBottom}
                className="absolute bottom-3 left-1/2 -translate-x-1/2 cd-btn-dark px-3.5 py-1.5 text-[11.5px] inline-flex items-center gap-1 shadow-md"
              >
                <ArrowDown className="w-3 h-3" />
                Latest
              </button>
            )}
          </div>

          {/* Upgraded Multi-line Brutalist Composer (pinned at bottom!) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className={`shrink-0 cd-card-brutal bg-white p-1.5 flex flex-col gap-1 ${
              overCharLimit ? 'border-[#c94b40]' : ''
            }`}
          >
            <div className="flex items-end gap-1.5">
              {/* Hidden file attach */}
              <input
                ref={attachRef}
                type="file"
                className="hidden"
                accept=".pdf,.docx,.xlsx,.xls,.csv,.tsv,.json,.md,.txt,.html,.htm,.xml,.yaml,.yml,.png,.jpg,.jpeg,.webp"
                onChange={(e) => handleInlineAttach(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={uploadingInline}
                onClick={() => attachRef.current?.click()}
                className="w-9 h-9 rounded-full hover:bg-[#ecebe4] text-[#575750] hover:text-[#181816] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                title="Attach college notice / PDF / image to KB"
                aria-label="Attach document"
              >
                <Paperclip className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={toggleVoiceInput}
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                  listening
                    ? 'bg-[#dcd455] text-[#181816] border border-[#181816] animate-pulse-dot'
                    : 'hover:bg-[#ecebe4] text-[#575750] hover:text-[#181816]'
                }`}
                title={listening ? 'Stop voice input' : `Speak question (${selectedLang === 'hi' ? 'hi-IN' : 'en-IN'})`}
                aria-label={listening ? 'Stop voice input' : 'Start voice input'}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (!overCharLimit) handleSend();
                  }
                }}
                placeholder={
                  uploadingInline
                    ? 'Indexing attached file into Knowledge Base…'
                    : listening
                      ? 'Listening… speak your question now'
                      : selectedLang === 'hi'
                        ? 'अपना कॉलेज प्रश्न लिखें… (Shift+Enter नई लाइन)'
                        : selectedLang === 'hinglish'
                          ? 'Apna campus doubt likho… (Shift+Enter newline)'
                          : 'Ask anything from your college docs… (EN / हिन्दी / Hinglish)'
                }
                className="flex-1 min-w-0 bg-transparent px-2 py-2 text-[14.5px] text-[#181816] placeholder:text-[#908f86] focus:outline-none resize-none leading-snug"
              />

              {loading ? (
                <button
                  type="button"
                  onClick={handleStop}
                  className="cd-btn-dark px-4 py-2.5 text-[13px] inline-flex items-center gap-1.5 shrink-0"
                >
                  <Square className="w-3 h-3 fill-current" />
                  Stop
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim() || overCharLimit || uploadingInline}
                  className="cd-btn-accent px-5 py-2.5 text-[13.5px] inline-flex items-center gap-1.5 shrink-0"
                >
                  Send
                  <Send className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Subtle footer status row inside composer */}
            <div className="px-2.5 pb-0.5 flex items-center justify-between gap-2 font-mono-tech text-[10px]">
              <span className="text-[#75746c]">
                Enter send · Shift+Enter newline · {useContext ? '2-turn memory ON' : 'standalone mode'}
              </span>
              <span
                className={
                  overCharLimit
                    ? 'text-[#a3261d] font-semibold'
                    : nearCharLimit
                      ? 'text-[#8a6a00] font-semibold'
                      : 'text-[#75746c]'
                }
              >
                {input.length}/{MAX_QUERY_CHARS}
              </span>
            </div>
          </form>
        </div>

        {/* RIGHT: Live Pipeline & Tactics Sidebar (independently scrollable on desktop; drawer on mobile) */}
        <aside
          className={`lg:col-span-4 cd-panel p-4 sm:p-5 space-y-4 overflow-y-auto no-scrollbar lg:block lg:h-full lg:min-h-0 ${
            pipelineDrawerOpen
              ? 'fixed inset-x-3 bottom-10 top-[76px] z-50 block shadow-2xl border-[1.5px] border-[#181816]'
              : 'hidden'
          }`}
        >
          <div className="flex lg:hidden items-center justify-between pb-2 border-b border-[#d6d5cb]">
            <span className="font-mono-tech text-[11px] uppercase tracking-wider text-[#181816] font-semibold">
              Pipeline & Controls
            </span>
            <button
              type="button"
              onClick={() => setPipelineDrawerOpen(false)}
              className="p-1 rounded-full bg-white border border-[#d6d5cb] cursor-pointer"
              aria-label="Close sidebar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div>
            <p className="font-mono-tech text-[10.5px] uppercase tracking-wider text-[#75746c] mb-3">
              Live Query Pipeline
            </p>
            <div className="flex flex-col items-center">
              {[
                { key: 'guard', title: '01 · Classify & guard', sub: '8 categories · EN / हिं / HG · injection filter' },
                { key: 'cache', title: '02 · Cache & FAQ check', sub: 'Repeated questions cost 0 tokens' },
                { key: 'retrieve', title: '03 · BM25 chunk retrieve', sub: 'Top 3–4 compact snippets only' },
                { key: 'synthesis', title: '04 · Tiered Groq reply', sub: 'Qwen 27B fast vs 120B complex · cited' },
              ].map((node, i, arr) => {
                const isHit =
                  activePipelineStep === node.key ||
                  (activePipelineStep === 'synthesis' && ['guard', 'retrieve'].includes(node.key));
                return (
                  <React.Fragment key={node.key}>
                    <div
                      className={`w-full rounded-xl px-4 py-3 border transition-all ${
                        isHit
                          ? 'bg-[#f4f2d1] border-[#181816] shadow-[2px_2px_0_#181816]'
                          : 'bg-white border-[#d6d5cb]'
                      }`}
                    >
                      <p className="text-[13px] font-semibold text-[#181816]">{node.title}</p>
                      <p className="text-[11.5px] text-[#575750] mt-0.5">{node.sub}</p>
                    </div>
                    {i < arr.length - 1 && (
                      <ArrowDown className="w-3.5 h-3.5 text-[#75746c] my-1" />
                    )}
                  </React.Fragment>
                );
              })}

              <ArrowDown className="w-3.5 h-3.5 text-[#75746c] my-1" />
              <div
                className={`w-full rounded-xl px-4 py-3 border border-dashed transition-all ${
                  activePipelineStep === 'fallback'
                    ? 'bg-[#fbe8e6] border-[#c94b40]'
                    : 'bg-white border-[#8d8c83]'
                }`}
              >
                <p className="text-[13px] font-semibold text-[#181816]">Fallback → Safe escalation</p>
                <p className="text-[11.5px] text-[#575750] mt-0.5">
                  If missing, vague, or blocked — never hallucinates
                </p>
              </div>
            </div>
          </div>

          {/* Token Savings Meter */}
          <div className="pt-4 border-t border-[#d6d5cb]">
            <p className="text-[11.5px] text-[#75746c]">Token efficiency — session</p>
            <p className="text-[36px] font-light tracking-[-0.03em] text-[#181816] leading-tight mt-0.5">
              {sessionSavingsPct}%
              <span className="text-[13px] font-normal text-[#575750] ml-2">saved</span>
            </p>
            <div className="mt-2 h-2.5 rounded-full bg-[#e3e2d9] border border-[#d6d5cb] overflow-hidden">
              <div
                className="h-full bg-[#181816] transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(4, sessionSavingsPct))}%` }}
              />
            </div>
            <p className="font-mono-tech text-[10.5px] text-[#75746c] mt-2">
              {sessionPrompt} tok sent vs {sessionSaved + sessionPrompt} naive full-KB
            </p>
          </div>

          {/* Output Tactics Switches */}
          <div className="pt-4 border-t border-[#d6d5cb] space-y-2">
            {[
              {
                key: 'strict',
                icon: Lock,
                title: 'Strict Doc Lock',
                sub: 'Refuse guessing missing facts',
                active: strictDocMode,
                toggle: () => setStrictDocMode((v) => !v),
              },
              {
                key: 'tactics',
                icon: ShieldCheck,
                title: 'Output Tactics',
                sub: 'Bullets, citations & 160w cap',
                active: outputTactics,
                toggle: () => setOutputTactics((v) => !v),
              },
              {
                key: 'memory',
                icon: Database,
                title: '2-Turn Memory',
                sub: useContext ? 'Follow-ups understand prior turn' : 'Zero history tokens sent',
                active: useContext,
                toggle: () => setUseContext((v) => !v),
              },
            ].map((sw) => {
              const Icon = sw.icon;
              return (
                <button
                  key={sw.key}
                  type="button"
                  role="switch"
                  aria-checked={sw.active}
                  onClick={sw.toggle}
                  className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white border border-[#d6d5cb] hover:border-[#181816] text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-3.5 h-3.5 text-[#181816] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-[#181816]">{sw.title}</p>
                      <p className="text-[11px] text-[#75746c] truncate">{sw.sub}</p>
                    </div>
                  </div>
                  <span
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                      sw.active ? 'bg-[#181816]' : 'bg-[#d6d5cb]'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                        sw.active ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-2 flex items-start gap-2 text-[11.5px] text-[#575750]">
            <FileText className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#181816]" />
            <span>Click any <code className="font-mono-tech text-[10.5px]">[C1]</code> badge inside a reply to highlight its source snippet.</span>
          </div>

          <button
            type="button"
            onClick={() => onJumpToPass(lastAssistant?.category || selectedCategory, lastAssistant?.promptText || lastAssistant?.content || '')}
            className="cd-btn-accent w-full py-2.5 text-[13.5px] inline-flex items-center justify-center gap-2"
          >
            <QrCode className="w-4 h-4" />
            Issue Helpdesk Pass
          </button>
        </aside>
      </div>
    </div>
  );
}
