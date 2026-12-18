import React, { useEffect, useState } from 'react';
import { ArrowRight, X, Sparkles } from 'lucide-react';
import { CATEGORY_LABELS } from '../lib/i18n.js';
import TitoMascot from './TitoMascot.jsx';

const LANG_CHOICES = [
  { id: 'auto', label: 'Auto-detect', sub: 'EN / हिं / HG' },
  { id: 'en', label: 'English', sub: 'Clear English' },
  { id: 'hi', label: 'हिन्दी', sub: 'देवनागरी लिपि' },
  { id: 'hinglish', label: 'Hinglish', sub: 'Roman Hindi' },
];

const QUICK_CATEGORIES = ['auto', 'fees', 'exams', 'timetable', 'hostel', 'scholarships', 'admissions', 'library'];

export default function StudentGateModal({ open, initialStudent, onSubmit, onClose, requiredForChat = false }) {
  const [name, setName] = useState(initialStudent?.name || '');
  const [rollNo, setRollNo] = useState(initialStudent?.rollNo || '');
  const [language, setLanguage] = useState(initialStudent?.language || 'auto');
  const [focusCategory, setFocusCategory] = useState(initialStudent?.focusCategory || 'auto');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName(initialStudent?.name || '');
      setRollNo(initialStudent?.rollNo || '');
      setLanguage(initialStudent?.language || 'auto');
      setFocusCategory(initialStudent?.focusCategory || 'auto');
      setError('');
    }
  }, [open, initialStudent]);

  useEffect(() => {
    if (!open || !onClose) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (cleaned.length < 2) {
      setError(
        language === 'hi'
          ? 'कृपया आगे बढ़ने से पहले अपना नाम लिखें।'
          : language === 'hinglish'
            ? 'Chat shuru karne se pehle apna naam zaroor likho.'
            : 'Please enter your name before heading into the chatbot.'
      );
      return;
    }
    onSubmit({
      name: cleaned,
      rollNo: rollNo.trim(),
      language,
      focusCategory,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#181816]/45 backdrop-blur-[3px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-gate-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-[540px] max-h-[92dvh] overflow-y-auto cd-card-brutal bg-[#f6f5f0] p-6 sm:p-8 animate-fade-up relative"
      >
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-5 right-5 w-8 h-8 rounded-full border border-[#d6d5cb] bg-white hover:border-[#181816] flex items-center justify-center cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4 text-[#181816]" />
          </button>
        )}

        <div className="flex items-center justify-between gap-4 mb-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#dcd455] border border-[#181816] text-[11.5px] font-semibold text-[#181816]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{requiredForChat ? 'Step 1 · TIT Student Entry' : 'TIT Student Profile'}</span>
          </div>
          <TitoMascot mood={name.trim().length >= 2 ? 'happy' : 'idle'} size={54} interactive={false} className="mr-7" />
        </div>

        <h2
          id="student-gate-title"
          className="text-[28px] sm:text-[32px] font-light tracking-[-0.03em] text-[#181816] leading-tight"
        >
          {language === 'hi'
            ? 'Tito से बात करने से पहले आपका नाम?'
            : language === 'hinglish'
              ? 'Tito se pehle apna naam batao'
              : 'Tell Tito who you are'}
        </h2>
        <p className="text-[13.5px] text-[#575750] mt-2 leading-relaxed">
          {language === 'hi'
            ? 'आपका नाम उत्तरों को व्यक्तिगत बनाने और हेल्पडेस्क पास बनाने के लिए उपयोग होता है।'
            : language === 'hinglish'
              ? 'Aapka naam personal replies aur Helpdesk Pass ID ke liye save hota hai (local browser only).'
              : 'Saved locally in your browser to personalize answers, tag exceptions, and issue Helpdesk Pass IDs.'}
        </p>

        {/* Name + Optional Roll No */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#575750] mb-1.5">
              Student Name *
            </label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Aarav Sharma / प्रिया वर्मा"
              className="cd-pill-input w-full px-4 py-2.5 text-[14px]"
              maxLength={60}
            />
          </div>
          <div>
            <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#575750] mb-1.5">
              Roll / Branch
            </label>
            <input
              type="text"
              value={rollNo}
              onChange={(e) => setRollNo(e.target.value)}
              placeholder="Optional · CSE-24"
              className="cd-pill-input w-full px-4 py-2.5 text-[13.5px]"
              maxLength={32}
            />
          </div>
        </div>
        {error && <p className="text-[12.5px] text-[#a3261d] font-medium mt-2">{error}</p>}

        {/* Language Segmented Selector */}
        <div className="mt-5">
          <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#575750] mb-2">
            Preferred Language (English · हिन्दी · Hinglish)
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {LANG_CHOICES.map((lc) => {
              const active = language === lc.id;
              return (
                <button
                  key={lc.id}
                  type="button"
                  onClick={() => setLanguage(lc.id)}
                  className={`px-3 py-2 rounded-2xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-[#181816] text-white border-[#181816] shadow-[2px_2px_0_#dcd455]'
                      : 'bg-white text-[#181816] border-[#d6d5cb] hover:border-[#181816]'
                  }`}
                >
                  <p className="text-[13px] font-semibold leading-tight">{lc.label}</p>
                  <p className={`font-mono-tech text-[10px] mt-0.5 ${active ? 'text-[#dcd455]' : 'text-[#75746c]'}`}>
                    {lc.sub}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Category Pre-scope */}
        <div className="mt-5">
          <label className="block font-mono-tech text-[11px] uppercase tracking-wider text-[#575750] mb-2">
            Start Category (reduces token usage)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_CATEGORIES.map((cid) => {
              const active = focusCategory === cid;
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() => setFocusCategory(cid)}
                  className={`px-3 py-1 rounded-full text-[12px] font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#181816] text-white border-[#181816]'
                      : 'bg-white text-[#575750] border-[#d6d5cb] hover:border-[#181816] hover:text-[#181816]'
                  }`}
                >
                  {CATEGORY_LABELS[cid]?.en || cid}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-7 flex items-center justify-between gap-3 pt-4 border-t border-[#d6d5cb]">
          <span className="font-mono-tech text-[11px] text-[#75746c]">Local session · editable anytime</span>
          <button
            type="submit"
            className="cd-btn-accent px-6 py-2.5 text-[14px] inline-flex items-center gap-2"
          >
            {language === 'hi'
              ? 'चैटबॉट खोलें'
              : language === 'hinglish'
                ? 'Chat kholo'
                : 'Enter chatbot'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
