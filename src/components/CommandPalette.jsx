import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  MessageSquare,
  FileText,
  ShieldCheck,
  Compass,
  Sparkles,
  Bus,
  GraduationCap,
  Utensils,
  Briefcase,
  QrCode,
  UserRound,
  X,
} from 'lucide-react';

export default function CommandPalette({
  open,
  onClose,
  onNavigate,
  onQuickAsk,
  onOpenStudentGate,
  onReplayStartup,
  docs = [],
}) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef(null);

  const actions = useMemo(() => {
    const base = [
      { id: 'nav-overview', group: 'Navigate', label: 'Overview & Live Pipeline', icon: Compass, run: () => onNavigate('overview') },
      { id: 'nav-chat', group: 'Navigate', label: 'Open Tito Chat Desk', icon: MessageSquare, run: () => onNavigate('chat') },
      { id: 'nav-docs', group: 'Navigate', label: 'Knowledge Studio (Upload Docs)', icon: FileText, run: () => onNavigate('docs') },
      { id: 'nav-guard', group: 'Navigate', label: 'Guardrails, Simulator & QR Pass', icon: ShieldCheck, run: () => onNavigate('guardrails') },
      { id: 'ask-bus', group: 'Quick TIT Questions', label: 'Bhopal Bus Routes & Return Timing', icon: Bus, run: () => onQuickAsk('What are TIT Bhopal morning bus routes and evening departure timing?', 'general') },
      { id: 'ask-fees', group: 'Quick TIT Questions', label: 'B.Tech Fees, Installments & Late Fine', icon: GraduationCap, run: () => onQuickAsk('What is the TIT Bhopal B.Tech fee structure, installment option, and late fine?', 'fees') },
      { id: 'ask-mess', group: 'Quick TIT Questions', label: 'Hostel Mess Weekly Menu & Curfew', icon: Utensils, run: () => onQuickAsk('Show the TIT hostel mess timings, special Sunday/Wednesday menu, and curfew.', 'hostel') },
      { id: 'ask-tp', group: 'Quick TIT Questions', label: 'Placement Cell Recruiters & Packages', icon: Briefcase, run: () => onQuickAsk('What is the TIT Bhopal placement eligibility, recruiters, and average package?', 'general') },
      { id: 'ask-mmvy', group: 'Quick TIT Questions', label: 'MMVY Medhavi Scholarship Eligibility', icon: Sparkles, run: () => onQuickAsk('What are the eligibility rules and documents for MMVY Medhavi scholarship?', 'scholarships') },
      { id: 'ask-uniform', group: 'Quick TIT Questions', label: 'Uniform Days & Dress Code', icon: Sparkles, run: () => onQuickAsk('TIT Bhopal mein uniform kab kab pehnani hai?', 'general') },
      { id: 'act-profile', group: 'Actions', label: 'Switch Student Name / Language', icon: UserRound, run: onOpenStudentGate },
      { id: 'act-pass', group: 'Actions', label: 'Issue Escalation QR Pass', icon: QrCode, run: () => onNavigate('guardrails') },
      { id: 'act-intro', group: 'Actions', label: 'Replay Startup Intro', icon: Sparkles, run: onReplayStartup },
    ];

    const docEntries = docs.slice(0, 12).map((d) => ({
      id: `doc-${d.id}`,
      group: 'TIT Documents',
      label: d.title,
      hint: d.category.toUpperCase(),
      icon: FileText,
      run: () => onQuickAsk(`Summarize key dates, rules, and amounts from "${d.title}".`, d.category),
    }));

    return [...base, ...docEntries];
  }, [docs, onNavigate, onOpenStudentGate, onQuickAsk, onReplayStartup]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        String(a.hint || '').toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter' && filtered[activeIdx]) {
        e.preventDefault();
        filtered[activeIdx].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, activeIdx, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[75] bg-[#181816]/45 backdrop-blur-[3px] flex items-start justify-center pt-[10vh] px-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Quick command palette"
    >
      <div className="w-full max-w-[580px] cd-card-brutal bg-[#f6f5f0] overflow-hidden animate-fade-up">
        <div className="flex items-center gap-2.5 px-4 py-3 bg-white border-b border-[#d6d5cb]">
          <Search className="w-4 h-4 text-[#75746c] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to view, doc, or ask TIT question… (↑↓ Enter)"
            className="flex-1 bg-transparent text-[14.5px] text-[#181816] placeholder:text-[#908f86] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-[#ecebe4] cursor-pointer"
            aria-label="Close command palette"
          >
            <X className="w-4 h-4 text-[#575750]" />
          </button>
        </div>

        <div className="max-h-[360px] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-[13px] text-[#75746c]">No shortcut matched &ldquo;{query}&rdquo;.</p>
              <button
                type="button"
                onClick={() => {
                  onQuickAsk(query, 'auto');
                  onClose();
                }}
                className="cd-btn-accent px-4 py-1.5 text-[12.5px]"
              >
                Ask Tito: &ldquo;{query.slice(0, 32)}&rdquo;
              </button>
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#dcd455] text-[#181816] border border-[#181816]'
                      : 'text-[#181816] hover:bg-white border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="text-[13.5px] font-medium truncate">{item.label}</span>
                  </div>
                  <span className="font-mono-tech text-[10px] uppercase text-[#575750] shrink-0">
                    {item.hint || item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-[#ecebe4] border-t border-[#d6d5cb] flex items-center justify-between font-mono-tech text-[10px] text-[#575750]">
          <span>↑↓ navigate · Enter run · Esc close</span>
          <span>TIT Bhopal · Tito Desk</span>
        </div>
      </div>
    </div>
  );
}
