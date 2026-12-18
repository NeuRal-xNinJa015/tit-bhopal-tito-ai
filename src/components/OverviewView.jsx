import React, { useState } from 'react';
import {
  FileUp,
  ShieldCheck,
  SearchCode,
  Sparkles,
  ArrowRight,
  Cpu,
  Languages,
  Gauge,
  Database,
  Eye,
  Send,
  Bus,
  Utensils,
  Briefcase,
  Award,
  BookOpen,
  Shirt,
} from 'lucide-react';
import { HERO_COPY } from '../lib/i18n.js';
import TitoMascot from './TitoMascot.jsx';

const TECH_PILLS = [
  { icon: Cpu, label: 'Groq LPU' },
  { icon: Sparkles, label: 'GPT-OSS 120B' },
  { icon: Gauge, label: 'Qwen 3.8 27B' },
  { icon: Eye, label: 'OCR' },
  { icon: Database, label: 'BM25 RAG' },
  { icon: Languages, label: 'EN · हिं · HG' },
];

const QUICK_LAUNCH = {
  en: [
    { category: 'fees', label: 'Fees & Fine', text: 'What is TIT B.Tech CSE fee, installment rule, and late fine?' },
    { category: 'general', label: 'Bus Routes', text: 'Show Bhopal bus routes (Kolar, MP Nagar) and return timing?' },
    { category: 'hostel', label: 'Mess Menu', text: 'What is the weekly hostel mess menu and curfew time?' },
    { category: 'exams', label: 'RGPV Rules', text: 'What is the RGPV 75% attendance rule and CGPA formula?' },
    { category: 'scholarships', label: 'MMVY Scheme', text: 'How to apply for MMVY Medhavi & MP Post-Matric scholarship?' },
  ],
  hi: [
    { category: 'fees', label: 'फीस और जुर्माना', text: 'TIT B.Tech CSE की फीस, किस्त और लेट फाइन नियम क्या हैं?' },
    { category: 'general', label: 'बस रूट', text: 'भोपाल बस रूट (कोलार, MP नगर) और शाम की वापसी टाइमिंग?' },
    { category: 'hostel', label: 'मेस मेनू', text: 'हॉस्टल मेस का साप्ताहिक मेनू और कर्फ्यू समय क्या है?' },
    { category: 'exams', label: 'RGPV नियम', text: 'RGPV 75% उपस्थिति नियम और CGPA प्रतिशत फॉर्मूला क्या है?' },
    { category: 'scholarships', label: 'MMVY', text: 'MMVY मेधावी छात्रवृत्ति की पात्रता और दस्तावेज़?' },
  ],
  hinglish: [
    { category: 'fees', label: 'Fees & fine', text: 'TIT B.Tech CSE fee kitni hai, installment milega kya?' },
    { category: 'general', label: 'Bus routes', text: 'Bhopal bus route timings (Kolar, MP Nagar) aur return kab?' },
    { category: 'hostel', label: 'Mess menu', text: 'Hostel mess menu (Wed/Sun special) aur curfew kya hai?' },
    { category: 'exams', label: 'RGPV rules', text: 'RGPV 75% attendance rule aur CGPA formula kya hai?' },
    { category: 'scholarships', label: 'MMVY', text: 'MMVY Medhavi scholarship ke liye kya criteria hai?' },
  ],
};

const TIT_CAMPUS_TOPICS = [
  { icon: Bus, title: 'Bhopal Bus Network', desc: '10 routes — Kolar, MP Nagar, Bairagarh, Mandideep & shuttles', cat: 'general', q: 'List all TIT Bhopal morning bus routes, timings, and transport fees.' },
  { icon: Utensils, title: 'Hostel & Mess Menu', desc: 'BH1–BH3 / GH1–GH2 fees, Mon–Sun menu & curfew times', cat: 'hostel', q: 'Show TIT hostel room fees, curfew timings, and weekly mess menu.' },
  { icon: Briefcase, title: 'T&P & Placements', desc: '60% rule, dream offer policy, recruiters & packages', cat: 'general', q: 'Explain TIT Bhopal T&P placement policy, top recruiters, and packages.' },
  { icon: Award, title: 'MMVY & Scholarships', desc: 'Medhavi Yojana, Post-Matric SC/ST/OBC, NSP & waivers', cat: 'scholarships', q: 'What scholarships are available at TIT Bhopal including MMVY and Post-Matric?' },
  { icon: BookOpen, title: 'RGPV Exams & ATKT', desc: '75% attendance, CGPA×10 formula, backlogs & revaluation', cat: 'exams', q: 'Explain RGPV exam pattern, attendance rules, CGPA to percentage, and ATKT fees.' },
  { icon: Shirt, title: 'Uniform, Clubs & Fest', desc: 'Dress code days, TechnoCrats Fest, coding clubs & gym', cat: 'general', q: 'What are TIT Bhopal uniform days, major clubs, and TechnoCrats Fest dates?' },
];

export default function OverviewView({
  student,
  uiLang = 'en',
  onStartChat,
  onQuickAsk,
  onOpenDocs,
  onOpenGuardrails,
  metrics,
}) {
  const effectiveLang = uiLang === 'auto' ? 'en' : uiLang;
  const copy = HERO_COPY[effectiveLang] || HERO_COPY.en;
  const quickItems = QUICK_LAUNCH[effectiveLang] || QUICK_LAUNCH.en;

  const [lowerTab, setLowerTab] = useState('pipeline'); // 'pipeline' | 'campus'
  const [activeNode, setActiveNode] = useState(1);
  const [heroInput, setHeroInput] = useState('');

  const docsCount = metrics?.documentsCount ?? 22;
  const chunksCount = metrics?.chunksCount ?? 60;
  const savingsPct = metrics?.totalQueries > 0 ? `${metrics.savingsPct}%` : '~90%';
  const avoidedLabel =
    metrics?.totalQueries > 0 ? `${metrics.apiCallsAvoided} blocked/cached` : '0-token guard';

  const nodeDetails = [
    {
      code: '01',
      title: 'Universal document ingestion',
      metric: `${docsCount} docs indexed`,
      body: 'Upload PDF, DOCX, XLSX, CSV, JSON, Markdown, or notice photos via OCR. Section-chunked & SHA-256 deduplicated.',
      actionLabel: 'Open Docs',
      onAction: onOpenDocs,
    },
    {
      code: '02',
      title: 'Zero-token pre-flight triage',
      metric: avoidedLabel,
      body: 'Classifies into 8 campus categories across EN/HI/Hinglish. Stops greetings, off-topic chatter & injections locally.',
      actionLabel: 'Try Simulator',
      onAction: onOpenGuardrails,
    },
    {
      code: '03',
      title: 'Cross-lingual BM25 retrieval',
      metric: `${chunksCount} chunks · ${savingsPct} saved`,
      body: 'Matches Hindi/Hinglish queries to English TIT docs and sends only the top 3–4 compact snippets to Groq.',
      actionLabel: 'Test in Chat',
      onAction: onStartChat,
    },
    {
      code: '04',
      title: 'Tiered Groq LPU + citations',
      metric: 'Qwen 27B · GPT-OSS 120B',
      body: 'Simple queries run fast on Qwen 3.8 27B; complex/Hindi ones route to GPT-OSS 120B with clickable [C#] citations.',
      actionLabel: 'Chat with Tito',
      onAction: onStartChat,
    },
  ];

  const handleHeroAsk = (e) => {
    e.preventDefault();
    const q = heroInput.trim();
    if (!q) {
      onStartChat();
      return;
    }
    setHeroInput('');
    onQuickAsk(q, 'auto');
  };

  const selectedDetail = nodeDetails[activeNode] || nodeDetails[1];

  return (
    <div className="h-full min-h-0 w-full max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-3 flex flex-col overflow-hidden">
      {/* Single viewport-fitted putty shell (internal scroll only on very short screens/mobile) */}
      <section className="flex-1 min-h-0 cd-panel p-4 sm:p-6 lg:p-7 flex flex-col gap-4 overflow-y-auto lg:overflow-hidden animate-fade-up">
        {/* TOP HERO BAND */}
        <div className="shrink-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-2.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#dcd455] text-[#181816] text-[11.5px] font-medium border border-[#181816]/15">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{copy.badge}</span>
              </div>
              {student?.name && (
                <span className="font-mono-tech text-[10.5px] text-[#575750] px-2.5 py-0.5 rounded-full bg-white border border-[#d6d5cb]">
                  {student.name}
                </span>
              )}
              <div className="hidden xl:flex items-center gap-1.5 ml-1">
                {TECH_PILLS.map((pill) => {
                  const Icon = pill.icon;
                  return (
                    <span
                      key={pill.label}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white border border-[#d6d5cb] text-[11px] font-medium text-[#181816]"
                    >
                      <Icon className="w-3 h-3 text-[#575750]" />
                      {pill.label}
                    </span>
                  );
                })}
              </div>
            </div>

            <h1 className="text-[30px] sm:text-[42px] lg:text-[46px] font-light tracking-[-0.036em] leading-[1.03] text-[#181816]">
              {copy.title}
            </h1>
            <p className="text-[13.5px] sm:text-[14.5px] text-[#575750] mt-2 leading-snug max-w-[66ch]">
              {copy.sub}
            </p>

            {/* Quick-ask hero bar + CTAs */}
            <div className="mt-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5 max-w-[780px]">
              <form
                onSubmit={handleHeroAsk}
                className="flex-1 min-w-0 cd-card-brutal bg-white p-1 flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={heroInput}
                  onChange={(e) => setHeroInput(e.target.value)}
                  placeholder={
                    effectiveLang === 'hi'
                      ? 'तुरंत सवाल पूछें… (फीस, बस, RGPV, मेस)'
                      : effectiveLang === 'hinglish'
                        ? 'Seedha pucho… (fees, bus, RGPV, mess)'
                        : 'Ask Tito directly… (EN / हिन्दी / Hinglish)'
                  }
                  className="flex-1 min-w-0 bg-transparent px-3 py-1.5 text-[13.5px] text-[#181816] placeholder:text-[#908f86] focus:outline-none"
                />
                <button
                  type="submit"
                  className="cd-btn-dark px-4 py-1.5 text-[12.5px] inline-flex items-center gap-1 shrink-0"
                >
                  Ask
                  <Send className="w-3 h-3" />
                </button>
              </form>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onStartChat}
                  className="cd-btn-accent px-5 py-2 text-[13px] inline-flex items-center gap-1.5"
                >
                  {copy.ctaPrimary}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onOpenDocs}
                  className="cd-btn-ghost px-4 py-2 text-[13px]"
                >
                  {copy.ctaSecondary}
                </button>
              </div>
            </div>

            <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <span className="font-mono-tech text-[10px] text-[#75746c] uppercase shrink-0">Try:</span>
              {quickItems.map((item) => (
                <button
                  key={item.text}
                  type="button"
                  onClick={() => onQuickAsk(item.text, item.category)}
                  className="px-2.5 py-0.5 rounded-full bg-white border border-[#d6d5cb] hover:border-[#181816] hover:bg-[#f4f2d1] text-[11.5px] text-[#181816] whitespace-nowrap transition-colors cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Tito Mascot Showcase */}
          <div className="hidden lg:flex cd-card-brutal bg-white px-4 py-3.5 items-center gap-3.5 shrink-0 max-w-[290px]">
            <TitoMascot mood="idle" size={82} showTipOnClick />
            <div className="min-w-0">
              <span className="font-mono-tech text-[9.5px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#f4f2d1] border border-[#c2b83e]">
                Live Campus Bot
              </span>
              <p className="text-[14px] font-semibold text-[#181816] mt-1">Hi, I&apos;m Tito!</p>
              <p className="text-[11.5px] text-[#575750] mt-0.5 leading-snug">
                Tap me for a TIT hack or press <kbd className="font-mono-tech text-[9.5px] px-1 py-0.5 bg-[#ecebe4] rounded">Ctrl+K</kbd>.
              </p>
            </div>
          </div>
        </div>

        {/* Lower Switcher Strip */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#d6d5cb]">
          <div className="inline-flex bg-white border border-[#d6d5cb] rounded-full p-0.5">
            <button
              type="button"
              onClick={() => setLowerTab('pipeline')}
              className={`px-3.5 py-1 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
                lowerTab === 'pipeline' ? 'bg-[#181816] text-white' : 'text-[#575750] hover:text-[#181816]'
              }`}
            >
              How it works (01–04)
            </button>
            <button
              type="button"
              onClick={() => setLowerTab('campus')}
              className={`px-3.5 py-1 rounded-full text-[12px] font-medium cursor-pointer transition-colors ${
                lowerTab === 'campus' ? 'bg-[#181816] text-white' : 'text-[#575750] hover:text-[#181816]'
              }`}
            >
              TIT Campus Explorer (6)
            </button>
          </div>

          <span className="font-mono-tech text-[10.5px] text-[#75746c]">
            {docsCount} docs · {chunksCount} chunks · {savingsPct} tokens saved
          </span>
        </div>

        {/* LOWER INTERACTIVE PANEL — fills remaining height cleanly */}
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-3 overflow-y-auto no-scrollbar">
          {lowerTab === 'pipeline' ? (
            <>
              <div className="relative pt-1">
                <svg
                  viewBox="0 0 1200 90"
                  preserveAspectRatio="none"
                  className="hidden lg:block absolute inset-x-0 top-[18px] w-full h-[76px] pointer-events-none"
                  aria-hidden="true"
                >
                  <path
                    d="M 110 46 C 260 80 320 14 470 28 C 610 40 660 76 800 66 C 950 56 1000 18 1100 42"
                    fill="none"
                    stroke="#b8b7ae"
                    strokeWidth="2"
                    className="animate-dash-flow"
                  />
                  <circle cx="260" cy="48" r="4" fill="#dcd455" stroke="#181816" strokeWidth="1" />
                  <circle cx="600" cy="44" r="4" fill="#dcd455" stroke="#181816" strokeWidth="1" />
                  <circle cx="910" cy="52" r="4" fill="#dcd455" stroke="#181816" strokeWidth="1" />
                </svg>

                <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    { idx: 0, icon: FileUp, code: '01', stat: `${docsCount} docs`, title: 'Ingest any doc', desc: 'PDF, DOCX, XLSX, CSV, JSON, MD or OCR photos.' },
                    { idx: 1, icon: ShieldCheck, code: '02', stat: avoidedLabel, title: 'Triage & guard', desc: '8 categories. Stops spam & injections locally.' },
                    { idx: 2, icon: SearchCode, code: '03', stat: `${chunksCount} ch · ${savingsPct}`, title: 'Retrieve snippets', desc: 'Cross-lingual BM25 sends top 3–4 chunks.' },
                    { idx: 3, icon: Sparkles, code: '04', stat: 'EN · हिं · HG', title: 'Cite & reply', desc: 'Qwen 27B / GPT-OSS 120B with [C#] proof.' },
                  ].map((node) => {
                    const Icon = node.icon;
                    const isActive = activeNode === node.idx;
                    return (
                      <button
                        key={node.code}
                        type="button"
                        onClick={() => setActiveNode(node.idx)}
                        aria-pressed={isActive}
                        className={`text-left p-3.5 transition-all cursor-pointer flex flex-col gap-2 ${
                          isActive ? 'cd-card-active bg-white' : 'cd-card hover:border-[#181816]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                              isActive
                                ? 'bg-[#181816] text-white'
                                : node.idx === 3
                                  ? 'bg-white text-[#181816] border-2 border-[#dcd455]'
                                  : 'bg-[#ecebe4] text-[#181816] border border-[#d6d5cb]'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </span>
                          <span className="font-mono-tech text-[10.5px] font-semibold text-[#181816]">
                            {node.stat}
                          </span>
                        </div>
                        <div>
                          <p className="font-mono-tech text-[10px] text-[#75746c]">{node.code}</p>
                          <h3 className="text-[14px] font-semibold text-[#181816] leading-snug">{node.title}</h3>
                          <p className="text-[12px] text-[#575750] mt-0.5 leading-snug">{node.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active step detail bar */}
              <div className="cd-card-brutal bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="font-mono-tech text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#dcd455] border border-[#181816]">
                      STEP {selectedDetail.code}
                    </span>
                    <span className="text-[13.5px] font-semibold text-[#181816] truncate">
                      {selectedDetail.title}
                    </span>
                    <span className="hidden md:inline font-mono-tech text-[10.5px] text-[#75746c]">
                      · {selectedDetail.metric}
                    </span>
                  </div>
                  <p className="text-[12.5px] text-[#575750] leading-snug">{selectedDetail.body}</p>
                </div>
                <button
                  type="button"
                  onClick={selectedDetail.onAction}
                  className="cd-btn-accent px-4 py-2 text-[12.5px] inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center"
                >
                  {selectedDetail.actionLabel}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {TIT_CAMPUS_TOPICS.map((topic) => {
                const Icon = topic.icon;
                return (
                  <button
                    key={topic.title}
                    type="button"
                    onClick={() => onQuickAsk(topic.q, topic.cat)}
                    className="text-left cd-card cd-lift p-3.5 cursor-pointer group flex items-start gap-3"
                  >
                    <div className="w-9 h-9 rounded-xl bg-[#ecebe4] group-hover:bg-[#dcd455] border border-[#d6d5cb] group-hover:border-[#181816] flex items-center justify-center shrink-0 transition-colors">
                      <Icon className="w-4 h-4 text-[#181816]" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[13.5px] font-semibold text-[#181816] truncate">{topic.title}</h3>
                        <span className="font-mono-tech text-[10px] text-[#75746c] group-hover:text-[#181816] shrink-0">↗</span>
                      </div>
                      <p className="text-[11.5px] text-[#575750] mt-0.5 leading-snug">{topic.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
