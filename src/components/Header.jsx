import React from 'react';
import { Compass, MessageSquare, FileText, ShieldCheck, UserRound, Search } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: Compass },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'docs', label: 'Docs', icon: FileText },
  { id: 'guardrails', label: 'Guardrails', icon: ShieldCheck },
];

export default function Header({
  activeTab,
  onSelectTab,
  student,
  onOpenStudentGate,
  onOpenCommandPalette,
  onReplayStartup,
  docsCount = 0,
}) {
  const shortLang =
    student?.language === 'hi' ? 'हिन्दी' : student?.language === 'hinglish' ? 'Hinglish' : student?.language === 'en' ? 'English' : 'Auto';

  return (
    <header className="w-full relative z-30 shrink-0">
      <div className="flex items-stretch h-[64px]">
        {/* Left light canvas logo area */}
        <div className="bg-[#ecebe4] flex items-center pl-4 sm:pl-7 pr-4 sm:pr-6 shrink-0">
          <button
            type="button"
            onClick={() => onSelectTab('overview')}
            onDoubleClick={onReplayStartup}
            title="chalkdesk (double-click to replay startup)"
            className="flex items-center gap-2.5 cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-[10px] bg-[#181816] text-[#ecebe4] flex items-center justify-center transition-transform group-hover:-rotate-3">
              <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2">
                <rect x="4" y="4" width="16" height="16" rx="2.5" />
                <line x1="8" y1="9.5" x2="16" y2="9.5" stroke="#dcd455" strokeWidth="2.2" />
                <line x1="8" y1="14" x2="13.2" y2="14" />
              </svg>
            </div>
            <div className="leading-none text-left">
              <span className="block text-[19px] sm:text-[21px] font-semibold tracking-[-0.03em] text-[#181816]">
                TIT Bhopal
              </span>
              <span className="hidden sm:block font-mono-tech text-[9.5px] tracking-wider uppercase text-[#75746c] mt-0.5">
                tito ai desk
              </span>
            </div>
          </button>
        </div>

        {/* Organic sweeping curved transition into dark charcoal bar */}
        <div className="hidden md:block w-[58px] shrink-0 overflow-hidden bg-[#ecebe4] -mr-px" aria-hidden="true">
          <svg viewBox="0 0 68 76" preserveAspectRatio="none" className="w-full h-full block">
            <path d="M 0 0 C 26 0 22 76 68 76 L 68 0 Z" fill="#1d1d1b" />
          </svg>
        </div>

        {/* Dark charcoal pill navigation bar */}
        <div className="flex-1 bg-[#1d1d1b] text-white flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 rounded-bl-[28px] md:rounded-bl-none">
          {/* Nav pills */}
          <nav className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-full text-[13px] sm:text-[13.5px] font-medium whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white text-[#181816] shadow-[0_1px_0_rgba(255,255,255,0.2)]'
                      : 'bg-[#32322f] text-[#e5e4dc] hover:bg-[#41413d]'
                  }`}
                >
                  <Icon className="w-[15px] h-[15px] shrink-0" strokeWidth={isActive ? 2.2 : 1.8} />
                  <span className="hidden sm:inline">{item.label}</span>
                  {item.id === 'docs' && docsCount > 0 && (
                    <span
                      className={`hidden lg:inline font-mono-tech text-[10px] px-1.5 py-0.5 rounded-full ${
                        isActive ? 'bg-[#ecebe4] text-[#181816]' : 'bg-[#1d1d1b] text-[#dcd455]'
                      }`}
                    >
                      {docsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Quick Ctrl+K + Acid-yellow student identity pill */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title="Quick Search & Shortcuts (Ctrl+K)"
              className="hidden md:inline-flex items-center gap-2 px-3 py-2 rounded-full bg-[#32322f] hover:bg-[#41413d] text-[#d9d8cf] text-[12px] font-mono-tech transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Search</span>
              <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-[#1d1d1b] text-[#dcd455]">⌘K</kbd>
            </button>
            <button
              type="button"
              onClick={onOpenStudentGate}
              className="inline-flex items-center gap-2.5 bg-[#dcd455] hover:bg-[#cfc641] text-[#181816] px-3.5 sm:px-4 py-1.5 rounded-full border border-[#181816]/15 transition-colors cursor-pointer"
              title="Edit student name or language"
            >
              <UserRound className="w-4 h-4 shrink-0" strokeWidth={2.1} />
              <div className="text-left leading-tight">
                <p className="text-[12.5px] font-semibold truncate max-w-[115px] sm:max-w-[140px]">
                  {student?.name ? student.name : 'Enter name'}
                </p>
                <p className="font-mono-tech text-[10px] text-[#3a3925] truncate max-w-[140px]">
                  {student?.name
                    ? `${student.rollNo ? `${student.rollNo} · ` : ''}${shortLang}`
                    : 'Required for chat'}
                </p>
              </div>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
