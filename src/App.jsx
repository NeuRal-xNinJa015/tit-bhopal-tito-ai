import React, { useCallback, useEffect, useState } from 'react';
import Header from './components/Header.jsx';
import StartupSplash from './components/StartupSplash.jsx';
import StudentGateModal from './components/StudentGateModal.jsx';
import OverviewView from './components/OverviewView.jsx';
import ChatView from './components/ChatView.jsx';
import DocsView from './components/DocsView.jsx';
import GuardrailsView from './components/GuardrailsView.jsx';
import ToastStack from './components/ToastStack.jsx';
import CommandPalette from './components/CommandPalette.jsx';
import TitoMascot from './components/TitoMascot.jsx';
import { api } from './lib/api.js';

const STUDENT_STORAGE_KEY = 'chalkdesk_student_v1';
const SPLASH_SEEN_KEY = 'chalkdesk_splash_seen_v1';
const THREADS_STORAGE_KEY = 'chalkdesk_threads_v1';

function createEmptyThread() {
  return {
    id: `thr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    title: 'New conversation',
    messages: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function loadStudent() {
  try {
    const raw = localStorage.getItem(STUDENT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function loadThreads() {
  try {
    const raw = localStorage.getItem(THREADS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // ignore storage errors
  }
  return [createEmptyThread()];
}

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [showSplash, setShowSplash] = useState(() => {
    try {
      return sessionStorage.getItem(SPLASH_SEEN_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [student, setStudent] = useState(() => loadStudent());
  const [gateOpen, setGateOpen] = useState(false);
  const [gateRequiredForChat, setGateRequiredForChat] = useState(false);
  const [pendingTabAfterGate, setPendingTabAfterGate] = useState(null);
  const [pendingPrompt, setPendingPrompt] = useState(null);

  const [health, setHealth] = useState({ groqConfigured: true, docTypes: [] });
  const [docs, setDocs] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [logs, setLogs] = useState([]);

  const [initialThreads] = useState(() => loadThreads());
  const [threads, setThreads] = useState(initialThreads);
  const [activeThreadId, setActiveThreadId] = useState(initialThreads[0].id);

  const [passDraft, setPassDraft] = useState(null);
  const [passScrollTick, setPassScrollTick] = useState(0);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  // Persist threads safely
  useEffect(() => {
    try {
      localStorage.setItem(THREADS_STORAGE_KEY, JSON.stringify(threads.slice(0, 20)));
    } catch {
      // ignore quota errors
    }
  }, [threads]);

  // Keep activeThreadId valid if deleted
  useEffect(() => {
    if (!threads.some((t) => t.id === activeThreadId) && threads.length > 0) {
      setActiveThreadId(threads[0].id);
    }
  }, [threads, activeThreadId]);

  const activeThread = threads.find((t) => t.id === activeThreadId) || threads[0];
  const activeMessages = activeThread?.messages || [];

  const setMessages = useCallback(
    (updater) => {
      setThreads((prev) =>
        prev.map((thr) => {
          if (thr.id !== activeThreadId) return thr;
          const nextMsgs = typeof updater === 'function' ? updater(thr.messages || []) : updater;
          const firstUser = nextMsgs.find((m) => m.role === 'user');
          const autoTitle =
            thr.title === 'New conversation' && firstUser?.content
              ? firstUser.content.slice(0, 38) + (firstUser.content.length > 38 ? '…' : '')
              : nextMsgs.length === 0
                ? 'New conversation'
                : thr.title;
          return {
            ...thr,
            title: autoTitle,
            messages: nextMsgs,
            updatedAt: new Date().toISOString(),
          };
        })
      );
    },
    [activeThreadId]
  );

  const handleNewThread = useCallback(() => {
    const fresh = createEmptyThread();
    setThreads((prev) => [fresh, ...prev].slice(0, 20));
    setActiveThreadId(fresh.id);
  }, []);

  const handleRenameThread = useCallback((id, newTitle) => {
    setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, title: newTitle } : t)));
  }, []);

  const handleDeleteThread = useCallback(
    (id) => {
      setThreads((prev) => {
        const remaining = prev.filter((t) => t.id !== id);
        if (remaining.length === 0) {
          const fresh = createEmptyThread();
          setActiveThreadId(fresh.id);
          return [fresh];
        }
        if (activeThreadId === id) {
          setActiveThreadId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeThreadId]
  );

  const pushToast = useCallback((toast) => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setToasts((prev) => [{ id, ...toast }, ...prev].slice(0, 3));
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refreshDocs = useCallback(async () => {
    try {
      const res = await api.listDocs();
      setDocs(res.documents || []);
    } catch {
      // backend may be starting up
    }
  }, []);

  const refreshMetrics = useCallback(async () => {
    try {
      const res = await api.metrics();
      setMetrics(res.metrics || null);
      setLogs(res.logs || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    api
      .health()
      .then((h) => setHealth(h))
      .catch(() => {});
    refreshDocs();
    refreshMetrics();
  }, [refreshDocs, refreshMetrics]);

  // Global Ctrl+K / Cmd+K Command Palette shortcut
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleEnterApp = () => {
    try {
      sessionStorage.setItem(SPLASH_SEEN_KEY, '1');
    } catch {
      // ignore
    }
    setShowSplash(false);
  };

  const navigateTab = (tab) => {
    if (tab === 'chat' && !student?.name) {
      setPendingTabAfterGate('chat');
      setGateRequiredForChat(true);
      setGateOpen(true);
      return;
    }
    setActiveTab(tab);
  };

  const handleQuickAsk = (text, category = 'auto') => {
    const cleanText = String(text || '').trim();
    if (!cleanText) {
      navigateTab('chat');
      return;
    }
    setPendingPrompt({ text: cleanText, category, ts: Date.now() });
    if (!student?.name) {
      setPendingTabAfterGate('chat');
      setGateRequiredForChat(true);
      setGateOpen(true);
      return;
    }
    setActiveTab('chat');
  };

  const handleSaveStudent = (profile) => {
    setStudent(profile);
    try {
      localStorage.setItem(STUDENT_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // ignore
    }
    setGateOpen(false);
    setGateRequiredForChat(false);
    pushToast({
      title: `Welcome, ${profile.name}`,
      detail: `Language: ${profile.language.toUpperCase()} · session active`,
      tone: 'accent',
    });
    if (pendingTabAfterGate) {
      setActiveTab(pendingTabAfterGate);
      setPendingTabAfterGate(null);
    }
  };

  const handleJumpToPass = (category, question) => {
    setPassDraft({ category: category || 'general', question: question || '' });
    setActiveTab('guardrails');
    setPassScrollTick((n) => n + 1);
  };

  return (
    <div className="h-dvh w-screen overflow-hidden bg-[#ecebe4] text-[#181816] flex flex-col">
      {showSplash && (
        <StartupSplash
          onEnter={handleEnterApp}
          groqReady={health.groqConfigured}
          docsCount={docs.length}
        />
      )}

      <Header
        activeTab={activeTab}
        onSelectTab={navigateTab}
        student={student}
        onOpenStudentGate={() => {
          setGateRequiredForChat(false);
          setPendingTabAfterGate(null);
          setGateOpen(true);
        }}
        onOpenCommandPalette={() => setCmdOpen(true)}
        onReplayStartup={() => setShowSplash(true)}
        docsCount={docs.length}
      />

      <main className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {activeTab === 'overview' && (
          <OverviewView
            student={student}
            uiLang={student?.language || 'en'}
            onStartChat={() => navigateTab('chat')}
            onQuickAsk={handleQuickAsk}
            onOpenDocs={() => navigateTab('docs')}
            onOpenGuardrails={() => navigateTab('guardrails')}
            metrics={metrics}
          />
        )}

        {activeTab === 'chat' && (
          <ChatView
            student={student}
            threads={threads}
            activeThreadId={activeThreadId}
            messages={activeMessages}
            setMessages={setMessages}
            onNewThread={handleNewThread}
            onSelectThread={(id) => setActiveThreadId(id)}
            onRenameThread={handleRenameThread}
            onDeleteThread={handleDeleteThread}
            pendingPrompt={pendingPrompt}
            onConsumePendingPrompt={() => setPendingPrompt(null)}
            metrics={metrics}
            onRefreshMetrics={refreshMetrics}
            onRefreshDocs={async () => {
              await refreshDocs();
              await refreshMetrics();
            }}
            onOpenDocs={() => navigateTab('docs')}
            onOpenStudentGate={() => {
              setGateRequiredForChat(false);
              setGateOpen(true);
            }}
            onJumpToPass={handleJumpToPass}
            pushToast={pushToast}
          />
        )}

        {activeTab === 'docs' && (
          <DocsView
            docs={docs}
            docTypes={health.docTypes || []}
            onRefreshDocs={async () => {
              await refreshDocs();
              await refreshMetrics();
            }}
            onAskDoc={handleQuickAsk}
            pushToast={pushToast}
          />
        )}

        {activeTab === 'guardrails' && (
          <GuardrailsView
            student={student}
            metrics={metrics}
            logs={logs}
            onRefreshMetrics={refreshMetrics}
            onAskCategory={handleQuickAsk}
            passDraft={passDraft}
            passScrollTick={passScrollTick}
            pushToast={pushToast}
          />
        )}
      </main>

      <footer className="shrink-0 h-[32px] border-t border-[#d6d5cb]/80 bg-[#ecebe4] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2 text-[10.5px] font-mono-tech text-[#75746c]">
        <span className="truncate">TIT Bhopal · Tito AI Helpdesk</span>
        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="hover:text-[#181816] underline underline-offset-2 cursor-pointer"
          >
            Ctrl+K
          </button>
          <button
            type="button"
            onClick={() => setShowSplash(true)}
            className="hidden sm:inline hover:text-[#181816] underline underline-offset-2 cursor-pointer"
          >
            Replay intro
          </button>
          <span className="hidden md:inline">EN · हिं · Hinglish · Groq LPU</span>
        </div>
      </footer>

      {/* Floating Tito quick-launcher on utility views (never overlaps Overview cards) */}
      {(activeTab === 'docs' || activeTab === 'guardrails') && !showSplash && (
        <div className="fixed bottom-11 left-4 z-40 hidden sm:flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigateTab('chat')}
            className="cd-card-brutal bg-[#f6f5f0] pl-1.5 pr-3.5 py-1 rounded-full flex items-center gap-2 cursor-pointer cd-lift"
            title="Ask Tito (TIT Bhopal AI Desk)"
          >
            <TitoMascot mood="idle" size={34} interactive={false} />
            <div className="text-left leading-tight">
              <p className="text-[11.5px] font-semibold text-[#181816]">Ask Tito</p>
              <p className="font-mono-tech text-[9px] text-[#75746c]">TIT AI</p>
            </div>
          </button>
        </div>
      )}

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onNavigate={navigateTab}
        onQuickAsk={handleQuickAsk}
        onOpenStudentGate={() => {
          setGateRequiredForChat(false);
          setGateOpen(true);
        }}
        onReplayStartup={() => setShowSplash(true)}
        docs={docs}
      />

      <StudentGateModal
        open={gateOpen}
        initialStudent={student}
        onSubmit={handleSaveStudent}
        onClose={() => {
          setGateOpen(false);
          setPendingTabAfterGate(null);
          setPendingPrompt(null);
        }}
        requiredForChat={gateRequiredForChat}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
