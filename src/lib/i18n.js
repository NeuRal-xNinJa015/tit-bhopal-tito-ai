export const LANG_OPTIONS = [
  { id: 'auto', label: 'Auto', short: 'AUTO', hint: 'Detect EN / हिं / HG' },
  { id: 'en', label: 'English', short: 'EN', hint: 'English responses' },
  { id: 'hi', label: 'हिन्दी', short: 'हिं', hint: 'Devanagari Hindi' },
  { id: 'hinglish', label: 'Hinglish', short: 'HG', hint: 'Roman Hindi + EN' },
];

export const CATEGORY_LABELS = {
  auto: { en: 'Auto-route', hi: 'ऑटो-श्रेणी', hinglish: 'Auto-route' },
  admissions: { en: 'Admissions', hi: 'प्रवेश', hinglish: 'Admissions' },
  fees: { en: 'Fees', hi: 'शुल्क / फीस', hinglish: 'Fees' },
  exams: { en: 'Exams', hi: 'परीक्षा', hinglish: 'Exams' },
  timetable: { en: 'Timetable', hi: 'समय सारणी', hinglish: 'Timetable' },
  hostel: { en: 'Hostel', hi: 'छात्रावास', hinglish: 'Hostel & Mess' },
  scholarships: { en: 'Scholarships', hi: 'छात्रवृत्ति', hinglish: 'Scholarships' },
  faculty: { en: 'Faculty', hi: 'शिक्षक संपर्क', hinglish: 'Faculty' },
  library: { en: 'Library', hi: 'पुस्तकालय', hinglish: 'Library' },
  general: { en: 'General', hi: 'सामान्य', hinglish: 'General' },
};

export function catLabel(id, lang = 'en') {
  const key = lang === 'hi' ? 'hi' : lang === 'hinglish' ? 'hinglish' : 'en';
  return CATEGORY_LABELS[id]?.[key] || id;
}

export const STARTER_PROMPTS = {
  en: [
    { category: 'fees', text: 'What is TIT B.Tech CSE fee, installment rule, and late fine?' },
    { category: 'exams', text: 'What is the RGPV 75% attendance rule and CGPA formula?' },
    { category: 'general', text: 'Show Bhopal bus routes (Kolar, MP Nagar) and return timing?' },
    { category: 'hostel', text: 'What is the weekly hostel mess menu and curfew time?' },
    { category: 'scholarships', text: 'How to apply for MMVY Medhavi & MP Post-Matric scholarship?' },
    { category: 'general', text: 'What are TIT placement eligibility, recruiters & packages?' },
  ],
  hi: [
    { category: 'fees', text: 'TIT B.Tech CSE की फीस, किस्त और लेट फाइन नियम क्या हैं?' },
    { category: 'exams', text: 'RGPV 75% उपस्थिति नियम और CGPA प्रतिशत फॉर्मूला क्या है?' },
    { category: 'general', text: 'भोपाल बस रूट (कोलार, MP नगर) और शाम की वापसी टाइमिंग?' },
    { category: 'hostel', text: 'हॉस्टल मेस का साप्ताहिक मेनू और कर्फ्यू समय क्या है?' },
    { category: 'scholarships', text: 'MMVY मेधावी छात्रवृत्ति की पात्रता और दस्तावेज़?' },
    { category: 'general', text: 'TIT प्लेसमेंट योग्यता, कंपनियाँ और पैकेज क्या हैं?' },
  ],
  hinglish: [
    { category: 'fees', text: 'TIT B.Tech CSE fee kitni hai, installment milega kya?' },
    { category: 'exams', text: 'RGPV 75% attendance rule aur CGPA formula kya hai?' },
    { category: 'general', text: 'Bhopal bus route timings (Kolar, MP Nagar) aur return kab?' },
    { category: 'hostel', text: 'Hostel mess menu (Wed/Sun special) aur curfew kya hai?' },
    { category: 'scholarships', text: 'MMVY Medhavi scholarship ke liye kya criteria hai?' },
    { category: 'general', text: 'TIT placement companies, uniform days aur packages batao?' },
  ],
};

export const HERO_COPY = {
  en: {
    badge: 'Technocrats Institute of Technology · Bhopal',
    title: 'Meet Tito. Every TIT answer, cited.',
    sub: 'Your integrated campus AI mascot pre-loaded with 22 TIT Bhopal guides — RGPV exams, fees, Bhopal bus routes, hostel mess menu, placements, MMVY scholarships, uniforms & clubs — answering in English, हिन्दी, or Hinglish.',
    ctaPrimary: 'Chat with Tito',
    ctaSecondary: 'Browse 22 docs',
    callout: 'Zero-token guardrails intercept spam, greetings & prompt injections',
  },
  hi: {
    badge: 'टेक्नोक्रेट्स इंस्टीट्यूट ऑफ टेक्नोलॉजी · भोपाल',
    title: 'मिलिए Tito से। हर TIT जवाब, प्रमाणित।',
    sub: '22 TIT भोपाल दस्तावेज़ों से लैस आपका स्मार्ट AI मित्र — RGPV परीक्षा, फीस, भोपाल बस रूट, हॉस्टल मेस मेनू, प्लेसमेंट, MMVY छात्रवृत्ति, यूनिफॉर्म और क्लब — अंग्रेज़ी, हिन्दी व हिंग्लिश में।',
    ctaPrimary: 'Tito से बात करें',
    ctaSecondary: 'दस्तावेज़ देखें',
    callout: 'जीरो-टोकन गार्डरेल स्पैम, अभिवादन और प्रॉम्प्ट इंजेक्शन को रोकता है',
  },
  hinglish: {
    badge: 'Technocrats Institute of Technology · Bhopal',
    title: 'Milo Tito se. Har TIT jawab, cited.',
    sub: '22 TIT Bhopal docs ke saath pre-loaded AI mascot — RGPV exams, fees, Bhopal bus routes, hostel mess menu, placements, MMVY scholarship, uniform aur clubs — English, हिन्दी aur Hinglish mein.',
    ctaPrimary: 'Tito se pucho',
    ctaSecondary: '22 docs dekho',
    callout: 'Zero-token guardrails spam, greetings aur injections ko turant rok dete hain',
  },
};

export const ROUTE_META = {
  'LOCAL-ZERO-TOKEN': { label: 'LOCAL · 0 TOKENS', tone: 'accent' },
  'CACHE-HIT': { label: 'CACHE HIT · 0 TOKENS', tone: 'accent' },
  'FAST-QWEN': { label: 'GROQ · QWEN 3.8 27B', tone: 'neutral' },
  'PRO-120B': { label: 'GROQ · GPT-OSS 120B', tone: 'dark' },
  'SMALL-8B': { label: 'GROQ · FAST TIER', tone: 'neutral' },
  'PRO-70B': { label: 'GROQ · PRO TIER', tone: 'dark' },
  'GUARDRAIL-BLOCK': { label: 'BLOCKED · GUARDRAIL', tone: 'danger' },
  'OFF-TOPIC-LOCAL': { label: 'OFF-TOPIC · 0 TOKENS', tone: 'muted' },
  'CLARIFY-LOCAL': { label: 'CLARIFY · 0 TOKENS', tone: 'accent' },
  'OUT-OF-DOCS': { label: 'OUT OF DOCS', tone: 'muted' },
  'EXTRACTIVE-FALLBACK': { label: 'EXTRACTIVE FALLBACK', tone: 'muted' },
  CANCELLED: { label: 'CANCELLED', tone: 'muted' },
};
