import React, { useEffect, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import TitoMascot from './TitoMascot.jsx';

const BOOT_STEPS = [
  { code: '01', label: 'TIT Bhopal 22-doc corpus mounted (RGPV · Buses · Mess · T&P)' },
  { code: '02', label: 'Tito mascot, zero-token guardrails & 8-category router armed' },
  { code: '03', label: 'Trilingual desk online — English · हिन्दी · Hinglish' },
];

export default function StartupSplash({ onEnter, groqReady, docsCount = 0 }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const t1 = setTimeout(() => setStep(1), 360);
    const t2 = setTimeout(() => setStep(2), 780);
    const t3 = setTimeout(() => setStep(3), 1180);
    const onKey = (e) => {
      if (e.key === 'Enter' || e.key === 'Escape') {
        onEnter();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      window.removeEventListener('keydown', onKey);
    };
  }, [onEnter]);

  return (
    <div className="fixed inset-0 z-[80] bg-[#ecebe4] cd-dot-grid flex items-center justify-center p-5">
      <div className="w-full max-w-[660px] max-h-[92dvh] overflow-y-auto cd-card-brutal bg-[#f6f5f0] p-6 sm:p-8 animate-fade-up">
        {/* Top micro-bar */}
        <div className="flex items-center justify-between gap-3 border-b border-[#d6d5cb] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[10px] bg-[#181816] text-[#ecebe4] flex items-center justify-center shrink-0">
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2">
                <rect x="4" y="4" width="16" height="16" rx="2.5" />
                <line x1="8" y1="9.5" x2="16" y2="9.5" stroke="#dcd455" strokeWidth="2.2" />
                <line x1="8" y1="14" x2="13" y2="14" />
              </svg>
            </div>
            <div>
              <p className="text-[17px] font-semibold tracking-tight leading-none text-[#181816]">TIT Bhopal</p>
              <p className="font-mono-tech text-[11px] text-[#75746c] mt-1 uppercase tracking-wider">
                Technocrats Institute of Technology · Tito AI
              </p>
            </div>
          </div>
          <span className="font-mono-tech text-[11px] px-3 py-1 rounded-full bg-[#f4f2d1] border border-[#181816] text-[#181816]">
            {groqReady ? 'GROQ LPU READY' : 'LOCAL MODE'}
          </span>
        </div>

        {/* Bold minimalist display + Tito welcome */}
        <div className="py-6 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-5">
          <div>
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#75746c] mb-3">
              BOOT SEQUENCE // MEET TITO
            </p>
            <h1 className="text-[38px] sm:text-[50px] font-light tracking-[-0.035em] leading-[1.03] text-[#181816]">
              Every answer,
              <span className="inline-block ml-2 px-3 pb-1 rounded-xl bg-[#dcd455] border-[1.5px] border-[#181816] font-normal">
                cited.
              </span>
            </h1>
            <p className="text-[14px] text-[#575750] mt-4 max-w-[44ch] leading-relaxed">
              Your interactive AI campus desk for{' '}
              <span className="text-[#181816] font-medium">Technocrats Institute of Technology</span> in{' '}
              <span className="text-[#181816] font-medium">English, हिन्दी,</span> and{' '}
              <span className="text-[#181816] font-medium">Hinglish</span>.
            </p>
          </div>
          <div className="self-center sm:self-auto shrink-0">
            <TitoMascot mood={step >= 3 ? 'happy' : 'thinking'} size={108} showTipOnClick />
          </div>
        </div>

        {/* Live checklist */}
        <div className="space-y-2.5 border-t border-[#d6d5cb] pt-5">
          {BOOT_STEPS.map((s, idx) => {
            const done = step > idx;
            return (
              <div
                key={s.code}
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border transition-all duration-300 ${
                  done
                    ? 'bg-white border-[#181816]'
                    : 'bg-[#efeee7] border-[#d6d5cb] opacity-60'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono-tech text-[11px] font-semibold text-[#75746c]">{s.code}</span>
                  <span className="text-[13px] text-[#181816] truncate">{s.label}</span>
                </div>
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    done ? 'bg-[#dcd455] border border-[#181816] text-[#181816]' : 'bg-[#e3e2d9]'
                  }`}
                >
                  {done && <Check className="w-3 h-3 stroke-[2.6]" />}
                </span>
              </div>
            );
          })}
        </div>

        {/* Progress bar */}
        <div className="mt-5 h-[5px] rounded-full bg-[#e3e2d9] overflow-hidden border border-[#d6d5cb]">
          <div className="h-full bg-[#181816] animate-bar-grow" />
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="font-mono-tech text-[11px] text-[#75746c]">
            {docsCount > 0 ? `${docsCount} college docs indexed · ready` : 'loading knowledge base…'}
          </div>
          <button
            type="button"
            onClick={onEnter}
            className="cd-btn-accent px-6 py-2.5 text-[14px] inline-flex items-center gap-2"
          >
            Meet Tito
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
