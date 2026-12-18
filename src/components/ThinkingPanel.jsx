import React, { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import TitoMascot from './TitoMascot.jsx';

const STAGES = [
  { key: 'guard', label: 'Scanning guardrails & language', detail: 'EN / हिन्दी / Hinglish · 8-category router' },
  { key: 'retrieve', label: 'Searching TIT Bhopal docs', detail: 'Cross-lingual BM25 snippet ranking' },
  { key: 'synthesis', label: 'Composing cited answer', detail: 'Grounding lock · inline [C#] citations' },
];

export default function ThinkingPanel({
  stage = 0,
  preferredTier = 'auto',
  language = 'auto',
  category = 'auto',
  queryPreview = '',
}) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => {
      setElapsedMs(Date.now() - start);
    }, 90);
    return () => clearInterval(timer);
  }, []);

  const modelLabel =
    preferredTier === 'pro'
      ? 'GPT-OSS 120B'
      : preferredTier === 'fast'
        ? 'Qwen 3.8 27B'
        : 'Auto (27B / 120B)';

  return (
    <div className="flex items-start gap-3 animate-fade-up" role="status" aria-live="polite">
      <TitoMascot mood="thinking" size={54} trackCursor={false} interactive={false} className="shrink-0 mt-1" />

      <div className="w-full max-w-[92%] cd-card-active bg-white p-4 sm:p-5 space-y-3.5">
        {/* Header bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#ecebe4]">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#dcd455] border border-[#181816] animate-pulse-dot" />
            <span className="text-[13px] font-semibold text-[#181816]">Tito is thinking…</span>
          </div>
          <div className="flex items-center gap-1.5 font-mono-tech text-[10px]">
            <span className="px-2 py-0.5 rounded-full bg-[#f4f2d1] border border-[#c2b83e] text-[#181816]">
              {modelLabel}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#f6f5f0] border border-[#d6d5cb] text-[#575750]">
              {(elapsedMs / 1000).toFixed(1)}s
            </span>
          </div>
        </div>

        {/* Query snippet context */}
        {queryPreview && (
          <p className="font-mono-tech text-[10.5px] text-[#75746c] truncate">
            query: &ldquo;{queryPreview}&rdquo; · cat:{category} · lang:{language}
          </p>
        )}

        {/* Live 3-stage reasoning stepper */}
        <div className="space-y-2">
          {STAGES.map((st, idx) => {
            const done = stage > idx;
            const active = stage === idx;
            return (
              <div
                key={st.key}
                className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl border transition-all duration-300 ${
                  active
                    ? 'bg-[#f4f2d1] border-[#181816] shadow-[2px_2px_0_#181816]'
                    : done
                      ? 'bg-[#f6f5f0] border-[#d6d5cb]'
                      : 'bg-white border-[#ecebe4] opacity-55'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold text-[#181816] truncate">
                    {st.label}
                  </p>
                  <p className="font-mono-tech text-[10px] text-[#575750] truncate">
                    {st.detail}
                  </p>
                </div>
                <span className="shrink-0">
                  {done ? (
                    <span className="w-5 h-5 rounded-full bg-[#181816] text-[#dcd455] flex items-center justify-center">
                      <Check className="w-3 h-3 stroke-[2.6]" />
                    </span>
                  ) : active ? (
                    <Loader2 className="w-4 h-4 text-[#181816] animate-spin" />
                  ) : (
                    <span className="block w-4 h-4 rounded-full border border-[#d6d5cb]" />
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {/* Skeleton answer preview shimmer */}
        <div className="space-y-2 pt-1" aria-hidden="true">
          <div className="h-3 rounded-full cd-shimmer w-[88%]" />
          <div className="h-3 rounded-full cd-shimmer w-[72%]" />
          <div className="h-3 rounded-full cd-shimmer w-[54%]" />
        </div>
      </div>
    </div>
  );
}
