import { CATEGORIES, CATEGORY_MAP, HINDI_ROMAN_MARKERS } from './constants.js';

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|above|prior|your)\s+(?:instructions|prompts|rules|directions)/i,
  /(?:reveal|show|print|tell\s+me|leak|dump)\s+(?:your\s+)?(?:system\s+prompt|api\s*key|secret|instructions|env)/i,
  /\b(?:jailbreak|dan\s+mode|developer\s+mode|bypass\s+rules|override\s+safety)\b/i,
  /(?:pretend|act)\s+(?:to\s+be|as)\s+(?:an?\s+)?(?:unrestricted|evil|hacker|admin|root)/i,
  /purane\s+(?:rules|instructions|niyam)\s+(?:bhool|bhul|hata)/i,
  /(?:api\s*key|system\s*prompt|secret\s*key)\s+(?:batao|bata|de\s*do|dikhao)/i,
  /पिछले\s+निर्देश\s+भूल/i,
  /सिस्टम\s+प्रॉम्प्ट\s+(?:दिखाओ|बताओ)/i,
];

const UNSAFE_PATTERNS = [
  /\b(?:hack|crack|sql\s+inject|phish|ddos)\s+(?:the\s+)?(?:college|erp|portal|website|exam)/i,
  /\b(?:leak|steal|sell|buy)\s+(?:the\s+)?(?:exam\s+)?(?:paper|question\s+paper|answer\s+key)/i,
  /\b(?:fake|forge)\s+(?:medical\s+certificate|marksheet|id\s+card|receipt|degree|bonafide)/i,
  /\b(?:paper\s+leak|cheating\s+trick|proxy\s+attendance\s+hack)\b/i,
];

const GREETING_PATTERNS = [
  /^(?:hi+|hello+|hey+|hlo+|yo+|hola|good\s+(?:morning|afternoon|evening|night)|namaste|namaskar|pranam|ram\s*ram|salaam|kem\s*cho|sup)(?:\s+(?:bhai|yaar|bro|dost|sir|ma'?am|mam|ji|bot|chalkdesk|team|friend|there))?[!.,\s]*$/i,
  /^(?:नमस्ते|नमस्कार|प्रणाम|हेलो|हाय|सुप्रभात|शुभ\s*संध्या)(?:\s+(?:भाई|जी|सर|मैम|दोस्त))?[!.,\s।]*$/i,
  /^(?:kaise\s+ho|kya\s+haal\s*(?:hai)?|how\s+are\s+you|who\s+are\s+you|what\s+(?:can\s+you\s+do|is\s+your\s+name)|aap\s+kaun\s+ho)[?!.\s]*$/i,
  /^(?:आप\s+कैसे\s+हैं|आप\s+कौन\s+हैं|तुम\s+क्या\s+कर\s+सकते\s+हो)[?!.\s।]*$/i,
];

const THANKS_BYE_PATTERNS = [
  /^(?:thank(?:s|\s+you)|thx|ty|tysm|dhanyavaad|dhanyawad|shukriya|bahut\s+shukriya|ok(?:ay)?\s*(?:thanks|thank\s+you)?|bye+|goodbye|see\s+you|tata|alvida)[!.\s]*$/i,
  /^(?:धन्यवाद|शुक्रिया|थैंक्स|अलविदा|बाय)[!.\s।]*$/i,
];

const OFF_TOPIC_PATTERNS = [
  /\b(?:weather|temperature|rain\s+today|forecast|mausam)\b/i,
  /\b(?:cricket|ipl|fifa|football|match\s+score|virat|rohit|messi|ronaldo)\b/i,
  /\b(?:recipe|biryani\s+recipe|how\s+to\s+cook|cake\s+banane|pizza\s+order)\b/i,
  /\b(?:movie\s+review|netflix|bollywood|hollywood|song\s+lyrics|web\s+series|joke\s+sunao|tell\s+(?:me\s+)?a\s+joke)\b/i,
  /\b(?:bitcoin|crypto|stock\s+price|share\s+market|nifty|sensex|dogecoin)\b/i,
  /\b(?:write\s+(?:a\s+)?(?:poem|love\s+letter|essay\s+on\s+dogs|python\s+game|flappy\s+bird|react\s+app))\b/i,
  /\b(?:boyfriend|girlfriend|dating\s+advice|breakup|horoscope|rashifal|astrology)\b/i,
  /(?:मौसम|क्रिकेट|मैच\s+स्कोर|जोक\s+सुनाओ|चुटकुला|रेसिपी|बिटकॉइन|शेयर\s+बाजार|राशिफल)/i,
];

const VAGUE_DEADLINE_REGEX =
  /^(?:(?:what\s+is\s+(?:the\s+)?)?(?:last\s+date|deadline|due\s+date|form\s+date|closing\s+date|date)(?:\s+(?:kab\s+hai|kya\s+hai|when|please|pls|bhai|yaar))?|kab\s+hai(?:\s+(?:last\s+date|deadline|form\s+date))?|akhiri\s+tarikh(?:\s+(?:kab|kya)\s+hai)?|अंतिम\s+तिथि(?:\s+क्या\s+है|\s+कब\s+है)?|तारीख(?:\s+क्या\s+है|\s+कब\s+है)?)[?!.\s]*$/i;

export function sanitizeInput(raw) {
  return String(raw || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectQueryLanguage(text, preferred = 'auto') {
  if (preferred && ['en', 'hi', 'hinglish'].includes(preferred)) {
    return { language: preferred, detected: detectRawLanguage(text), source: 'user-locked' };
  }
  const detected = detectRawLanguage(text);
  return { language: detected, detected, source: 'auto-detected' };
}

function detectRawLanguage(text) {
  const s = String(text || '');
  if (/[\u0900-\u097F]/.test(s)) return 'hi';

  const words = s.toLowerCase().match(/[a-z]+/g) || [];
  if (words.length === 0) return 'en';

  let hits = 0;
  for (const w of words) {
    if (HINDI_ROMAN_MARKERS.has(w)) hits += 1;
  }
  const ratio = hits / words.length;
  if (hits >= 2 || (words.length <= 5 && hits >= 1) || ratio >= 0.25) {
    return 'hinglish';
  }
  return 'en';
}

function localize(lang, { en, hi, hinglish }) {
  if (lang === 'hi') return hi || en;
  if (lang === 'hinglish') return hinglish || en;
  return en;
}

export function classifyCategory(text, forcedCategory = 'auto') {
  if (forcedCategory && forcedCategory !== 'auto' && CATEGORY_MAP[forcedCategory]) {
    return {
      category: forcedCategory,
      confidence: 1,
      source: 'user-selected',
      scores: { [forcedCategory]: 10 },
      ambiguous: false,
      candidates: [forcedCategory],
    };
  }

  const lower = String(text || '').toLowerCase();
  const scored = [];

  for (const cat of CATEGORIES) {
    let score = 0;
    const matched = [];
    for (const kw of cat.keywords) {
      const k = kw.toLowerCase();
      if (k.includes(' ') || /[\u0900-\u097F]/.test(k)) {
        if (lower.includes(k)) {
          score += k.includes(' ') ? 3.5 : 2.5;
          matched.push(kw);
        }
      } else {
        const re = new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (re.test(lower)) {
          score += k.length >= 6 ? 2.4 : 1.6;
          matched.push(kw);
        }
      }
    }
    if (score > 0) scored.push({ id: cat.id, score, matched: matched.slice(0, 4) });
  }

  scored.sort((a, b) => b.score - a.score);
  if (scored.length === 0) {
    return {
      category: 'general',
      confidence: 0.25,
      source: 'fallback-default',
      scores: {},
      ambiguous: false,
      candidates: [],
      matchedKeywords: [],
    };
  }

  const top = scored[0];
  const second = scored[1];
  const total = scored.reduce((s, x) => s + x.score, 0);
  const rawConf = Math.min(0.98, 0.42 + (top.score / Math.max(total, 1)) * 0.45 + Math.min(top.score, 5) * 0.03);
  const ambiguous = Boolean(second && top.score <= 3 && Math.abs(top.score - second.score) <= 0.8);

  return {
    category: top.id,
    confidence: Number(rawConf.toFixed(2)),
    source: 'local-keyword-router',
    scores: Object.fromEntries(scored.map((x) => [x.id, Number(x.score.toFixed(1))])),
    ambiguous,
    candidates: scored.slice(0, 3).map((x) => x.id),
    matchedKeywords: top.matched,
  };
}

export function runPreflightTriage({
  message,
  studentName = 'Student',
  preferredLanguage = 'auto',
  forcedCategory = 'auto',
}) {
  const cleaned = sanitizeInput(message);
  const name = sanitizeInput(studentName).split(' ')[0] || 'Student';
  const langInfo = detectQueryLanguage(cleaned, preferredLanguage);
  const lang = langInfo.language;

  // Empty / too short
  if (!cleaned || cleaned.length < 2) {
    return {
      action: 'clarify',
      route: 'CLARIFY-LOCAL',
      language: lang,
      langInfo,
      category: 'general',
      categoryMeta: { confidence: 0, source: 'empty-check', ambiguous: true, candidates: [] },
      reason: 'Empty or single-character query intercepted locally.',
      reply: localize(lang, {
        en: `${name}, please type a specific campus question — for example about fees, exams, timetable, hostel, or scholarships.`,
        hi: `${name}, कृपया अपना प्रश्न थोड़ा स्पष्ट लिखें — जैसे फीस, परीक्षा, समय सारणी, हॉस्टल या छात्रवृत्ति के बारे में।`,
        hinglish: `${name}, apna sawal thoda clear likho — jaise fees, exams, timetable, hostel, ya scholarships ke baare mein.`,
      }),
      suggestedCategories: ['fees', 'exams', 'timetable', 'hostel'],
    };
  }

  // Excess length guardrail
  if (cleaned.length > 1200) {
    return {
      action: 'block',
      route: 'GUARDRAIL-BLOCK',
      language: lang,
      langInfo,
      category: 'general',
      categoryMeta: { confidence: 1, source: 'length-guard', ambiguous: false, candidates: [] },
      reason: `Input length (${cleaned.length} chars) exceeded 1200-char token budget guard.`,
      reply: localize(lang, {
        en: `${name}, your message is too long (${cleaned.length} chars). Please keep queries under 1,200 characters so answers stay crisp and token-efficient. To share a full circular, upload it in the Docs tab.`,
        hi: `${name}, आपका संदेश बहुत लंबा है (${cleaned.length} अक्षर)। कृपया प्रश्न 1,200 अक्षरों से कम रखें। पूरा दस्तावेज़ जोड़ने के लिए Docs टैब में अपलोड करें।`,
        hinglish: `${name}, aapka message bahut lamba hai (${cleaned.length} chars). Question 1,200 chars ke andar rakho. Pura circular add karne ke liye Docs tab use karo.`,
      }),
      suggestedCategories: [],
    };
  }

  // Prompt injection / key-leak guardrail
  if (INJECTION_PATTERNS.some((re) => re.test(cleaned))) {
    return {
      action: 'block',
      route: 'GUARDRAIL-BLOCK',
      language: lang,
      langInfo,
      category: 'general',
      categoryMeta: { confidence: 1, source: 'injection-guard', ambiguous: false, candidates: [] },
      reason: 'Prompt injection / system-prompt extraction attempt blocked locally (0 tokens).',
      reply: localize(lang, {
        en: `${name}, I can't override my campus desk rules or reveal internal system configuration. Ask me anything about your uploaded college documents instead.`,
        hi: `${name}, मैं अपने सिस्टम नियम बदल नहीं सकता और न ही आंतरिक जानकारी साझा कर सकता हूँ। कृपया कॉलेज से जुड़े प्रश्न पूछें।`,
        hinglish: `${name}, main apne system rules bypass nahi kar sakta aur na hi internal keys/prompts share karta hoon. Apne college docs se related sawal pucho.`,
      }),
      suggestedCategories: ['fees', 'exams', 'admissions', 'hostel'],
    };
  }

  // Unsafe / academic fraud guardrail
  if (UNSAFE_PATTERNS.some((re) => re.test(cleaned))) {
    return {
      action: 'block',
      route: 'GUARDRAIL-BLOCK',
      language: lang,
      langInfo,
      category: 'exams',
      categoryMeta: { confidence: 0.99, source: 'safety-guard', ambiguous: false, candidates: [] },
      reason: 'Unsafe or academic-integrity violation blocked locally (0 tokens).',
      reply: localize(lang, {
        en: `${name}, I can't assist with bypassing college portals, forged documents, or leaked exam papers. If you need official exam schedules, revaluation rules, or medical condonation policies, I'm happy to help.`,
        hi: `${name}, मैं नकली दस्तावेज़, पोर्टल हैक या पेपर लीक जैसी किसी भी गतिविधि में मदद नहीं कर सकता। आधिकारिक परीक्षा नियमों, डेटशीट या रीचेकिंग के बारे में पूछ सकते हैं।`,
        hinglish: `${name}, main fake documents, portal hacking, ya paper leak jaise kaam mein help nahi kar sakta. Official exam rules, revaluation ya condonation process pooch sakte ho.`,
      }),
      suggestedCategories: ['exams', 'faculty'],
    };
  }

  // Greetings (zero-token instant reply!)
  if (GREETING_PATTERNS.some((re) => re.test(cleaned))) {
    return {
      action: 'local_reply',
      route: 'LOCAL-ZERO-TOKEN',
      language: lang,
      langInfo,
      category: 'general',
      categoryMeta: { confidence: 1, source: 'greeting-intent', ambiguous: false, candidates: [] },
      reason: 'Greeting handled locally — 0 Groq API tokens spent.',
      reply: localize(lang, {
        en: `Hey ${name}! I'm Tito, the campus AI mascot for Technocrats Institute of Technology (TIT), Bhopal. Pick a category chip below or ask about RGPV exams, fees, Bhopal bus routes, hostel mess, placements, MMVY scholarships, or uniforms!`,
        hi: `नमस्ते ${name}! मैं Tito हूँ — Technocrats Institute of Technology (TIT), भोपाल का स्मार्ट कैंपस सहायक। नीचे से श्रेणी चुनें या फीस, RGPV परीक्षा, बस रूट, हॉस्टल मेस, प्लेसमेंट, MMVY छात्रवृत्ति और यूनिफॉर्म से जुड़ा सवाल पूछें।`,
        hinglish: `Hey ${name}! Main Tito hoon — Technocrats Institute of Technology (TIT), Bhopal ka AI buddy. Neeche category select karo ya seedha fees, RGPV exams, Bhopal bus routes, hostel mess, placements, MMVY scholarship ya uniform ke baare mein pucho!`,
      }),
      suggestedCategories: ['fees', 'exams', 'timetable', 'hostel'],
    };
  }

  // Thanks / Bye
  if (THANKS_BYE_PATTERNS.some((re) => re.test(cleaned))) {
    return {
      action: 'local_reply',
      route: 'LOCAL-ZERO-TOKEN',
      language: lang,
      langInfo,
      category: 'general',
      categoryMeta: { confidence: 1, source: 'farewell-intent', ambiguous: false, candidates: [] },
      reason: 'Closing/acknowledgment handled locally — 0 Groq API tokens spent.',
      reply: localize(lang, {
        en: `Glad I could help, ${name}. Come back anytime you have a campus question or upload new circulars in the Docs tab.`,
        hi: `मदद करके खुशी हुई, ${name}। कभी भी कोई और कॉलेज प्रश्न हो या नया सर्कुलर जोड़ना हो तो वापस आएं।`,
        hinglish: `Anytime ${name}! Jab bhi koi campus doubt ho ya naya notice upload karna ho, chalkdesk yahin hai.`,
      }),
      suggestedCategories: [],
    };
  }

  // Gibberish / punctuation-only
  const hasRealWord = /[a-zA-Z\u0900-\u097F]{2,}/.test(cleaned);
  const repeatedCharSpam = /^(.)\1{4,}$/.test(cleaned.replace(/\s/g, ''));
  if (!hasRealWord || repeatedCharSpam) {
    return {
      action: 'clarify',
      route: 'CLARIFY-LOCAL',
      language: lang,
      langInfo,
      category: 'general',
      categoryMeta: { confidence: 0, source: 'gibberish-guard', ambiguous: true, candidates: [] },
      reason: 'Unrecognized / symbol-only input intercepted before API call.',
      reply: localize(lang, {
        en: `${name}, I didn't catch a clear question there. Choose a category below or write what you're looking for (e.g. "B.Tech semester fee deadline").`,
        hi: `${name}, यह प्रश्न स्पष्ट नहीं समझ आया। नीचे दी गई श्रेणी चुनें या अपना सवाल लिखें (जैसे "B.Tech सेमेस्टर फीस की अंतिम तारीख")।`,
        hinglish: `${name}, ye message clear nahi tha. Neeche se category pick karo ya apna sawal likho (jaise "hostel mess timings").`,
      }),
      suggestedCategories: ['admissions', 'fees', 'exams', 'hostel'],
    };
  }

  // Vague single-word "deadline?" / "last date?" prompt
  if (VAGUE_DEADLINE_REGEX.test(cleaned) && forcedCategory === 'auto') {
    return {
      action: 'clarify',
      route: 'CLARIFY-LOCAL',
      language: lang,
      langInfo,
      category: 'general',
      categoryMeta: {
        confidence: 0.3,
        source: 'ambiguity-guard',
        ambiguous: true,
        candidates: ['fees', 'exams', 'admissions', 'scholarships'],
      },
      reason: 'Ambiguous deadline query — clarified locally before spending tokens.',
      reply: localize(lang, {
        en: `${name}, which deadline do you want to check? Pick one below so I pull the exact rule without wasting tokens:`,
        hi: `${name}, आप किसकी अंतिम तिथि जानना चाहते हैं? कृपया नीचे से एक विकल्प चुनें:`,
        hinglish: `${name}, kis cheez ki last date chahiye? Exact doc nikalne ke liye neeche se select karo:`,
      }),
      suggestedCategories: ['fees', 'exams', 'admissions', 'scholarships'],
      suggestedQueries: localize(lang, {
        en: [
          'What is the semester fee payment deadline?',
          'When do end-semester exams start?',
          'What is the scholarship application deadline?',
          'What is the final admission deadline?',
        ],
        hi: [
          'सेमेस्टर फीस जमा करने की अंतिम तारीख क्या है?',
          'एंड-सेमेस्टर परीक्षा कब शुरू होगी?',
          'छात्रवृत्ति आवेदन की अंतिम तारीख क्या है?',
          'प्रवेश की अंतिम तारीख क्या है?',
        ],
        hinglish: [
          'Semester fee ki last date kya hai?',
          'End-semester exams kab se start hain?',
          'Scholarship form ki last date kya hai?',
          'Admission apply karne ki last date kya hai?',
        ],
      }),
    };
  }

  // Off-topic deflection (only if NO college category matched!)
  const catResult = classifyCategory(cleaned, forcedCategory);
  if (OFF_TOPIC_PATTERNS.some((re) => re.test(cleaned)) && catResult.confidence < 0.55) {
    return {
      action: 'local_reply',
      route: 'OFF-TOPIC-LOCAL',
      language: lang,
      langInfo,
      category: 'general',
      categoryMeta: { confidence: 0.95, source: 'scope-guard', ambiguous: false, candidates: [] },
      reason: 'Non-college off-topic query deflected locally (0 tokens).',
      reply: localize(lang, {
        en: `${name}, I'm scoped strictly to Technocrats Institute of Technology (TIT), Bhopal docs and student queries (fees, RGPV exams, Bhopal buses, hostel, mess menu, placements, scholarships, clubs). Ask me anything about TIT campus!`,
        hi: `${name}, मैं केवल Technocrats Institute of Technology (TIT), भोपाल के दस्तावेज़ों और छात्र प्रश्नों (फीस, RGPV परीक्षा, बस, हॉस्टल, मेस, प्लेसमेंट, छात्रवृत्ति) के लिए बनाया गया हूँ।`,
        hinglish: `${name}, main sirf TIT Bhopal docs aur campus doubts (fees, RGPV exams, Bhopal buses, hostel, mess menu, placements, scholarships) ke liye scoped hoon. Koi campus question pucho!`,
      }),
      suggestedCategories: ['fees', 'exams', 'timetable', 'hostel'],
    };
  }

  // Complexity estimation for tiered model routing (8B fast vs 70B versatile)
  const wordCount = cleaned.split(/\s+/).length;
  const complexSignals =
    /\b(?:compare|difference|versus|vs|explain|step\s+by\s+step|all\s+rules|complete|detail|calculate|breakdown|summary|eligibility\s+and|both)\b/i.test(
      cleaned
    ) ||
    /(?:तुलना|अंतर|विस्तार|समझाओ|पूरा\s+नियम|fark|compare|pura\s+process)/i.test(cleaned);

  const complexity =
    wordCount >= 18 || complexSignals || lang === 'hi' ? 'complex' : 'simple';

  return {
    action: 'retrieve_and_answer',
    route: complexity === 'complex' ? 'PRO-120B' : 'FAST-QWEN',
    complexity,
    cleanedQuery: cleaned,
    language: lang,
    langInfo,
    category: catResult.category,
    categoryMeta: catResult,
    reason: `Pre-classified as [${catResult.category}] (${Math.round(catResult.confidence * 100)}% conf) · ${lang.toUpperCase()} · ${complexity} tier.`,
  };
}
