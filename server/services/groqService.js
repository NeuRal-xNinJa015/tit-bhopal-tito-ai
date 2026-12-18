import { CATEGORY_MAP } from './constants.js';
import { estimateTokens } from './store.js';

const LANGUAGE_INSTRUCTIONS = {
  en: 'Respond strictly in clear, natural English.',
  hi: 'Strictly respond in natural Devanagari Hindi (हिन्दी). Keep numbers, INR (₹), emails, and acronyms (ERP, CGPA, B.Tech, HOD) exact.',
  hinglish:
    'Respond strictly in friendly, crisp Hinglish (Romanized Hindi mixed with English college terms, like "Semester fee ki last date 15 August 2026 hai."). Keep numbers, dates, ₹ amounts, and emails exact.',
};

const FOLLOWUP_MAP = {
  fees: {
    en: ['Late fine after deadline?', 'How to get a fee refund?', 'Online payment portal details?'],
    hi: ['देरी पर कितना जुर्माना लगेगा?', 'फीस रिफंड का नियम क्या है?', 'ऑनलाइन भुगतान कैसे करें?'],
    hinglish: ['Late fine kitna lagta hai?', 'Fee refund policy kya hai?', 'Online fee payment kaise kare?'],
  },
  exams: {
    en: ['Minimum attendance needed?', 'Backlog exam form fee?', 'How to apply for revaluation?'],
    hi: ['न्यूनतम उपस्थिति कितनी चाहिए?', 'बैक पेपर फॉर्म फीस क्या है?', 'रीवैल्यूएशन कैसे करें?'],
    hinglish: ['Minimum attendance kitni chahiye?', 'Backlog exam fee kitni hai?', 'Revaluation kaise apply kare?'],
  },
  hostel: {
    en: ['Mess timings and menu?', 'Night curfew gate timing?', 'How to apply for outpass?'],
    hi: ['मेस का समय और मेनू क्या है?', 'रात का कर्फ्यू समय क्या है?', 'आउटपास कैसे लें?'],
    hinglish: ['Mess timings aur menu kya hai?', 'Hostel curfew timing kya hai?', 'Outpass kaise apply kare?'],
  },
  timetable: {
    en: ['When are the major holidays?', 'Daily lecture timings?', 'When does the next semester start?'],
    hi: ['मुख्य छुट्टियाँ कब हैं?', 'दैनिक कक्षा का समय क्या है?', 'अगला सेमेस्टर कब शुरू होगा?'],
    hinglish: ['Holidays list kab kab hai?', 'Daily class timings kya hai?', 'Next semester kab start hoga?'],
  },
  scholarships: {
    en: ['Merit scholarship CGPA criteria?', 'Documents needed for financial aid?', 'Scholarship application deadline?'],
    hi: ['मेरिट छात्रवृत्ति की शर्तें?', 'कौन से दस्तावेज़ लगेंगे?', 'छात्रवृत्ति की अंतिम तारीख?'],
    hinglish: ['Merit scholarship criteria kya hai?', 'Kaunse documents chahiye?', 'Scholarship last date kya hai?'],
  },
  admissions: {
    en: ['Documents required for verification?', 'B.Tech eligibility criteria?', 'Admissions office contact?'],
    hi: ['सत्यापन के लिए दस्तावेज़?', 'B.Tech प्रवेश की पात्रता?', 'प्रवेश कार्यालय का संपर्क?'],
    hinglish: ['Verification documents list?', 'B.Tech eligibility kya hai?', 'Admissions office contact?'],
  },
  faculty: {
    en: ['CSE HOD cabin & email?', 'Placement officer contact?', 'Chief Warden office hours?'],
    hi: ['CSE HOD केबिन और ईमेल?', 'प्लेसमेंट सेल संपर्क?', 'चीफ वार्डन से मिलने का समय?'],
    hinglish: ['CSE HOD ka cabin aur email?', 'TPO placement contact?', 'Warden office timing?'],
  },
  library: {
    en: ['How many books can UG borrow?', 'Library late fine per day?', 'Exam week extended timings?'],
    hi: ['UG छात्र कितनी किताबें ले सकते हैं?', 'देरी का जुर्माना कितना है?', 'परीक्षा के समय लाइब्रेरी टाइमिंग?'],
    hinglish: ['UG kitni books issue kar sakte hai?', 'Library late fine kitna hai?', 'Exam week timings kya hai?'],
  },
  general: {
    en: ['Bhopal bus routes & timings?', 'Placement eligibility & packages?', 'Uniform days & campus timings?'],
    hi: ['भोपाल बस रूट और टाइमिंग?', 'प्लेसमेंट के नियम और पैकेज?', 'यूनिफॉर्म और कॉलेज टाइमिंग?'],
    hinglish: ['Bhopal bus routes & timing kya hai?', 'Placement eligibility aur package?', 'Uniform kab kab pehnani hai?'],
  },
};

export function getFollowUps(category, language) {
  const pack = FOLLOWUP_MAP[category] || FOLLOWUP_MAP.general;
  return pack[language] || pack.en;
}

function buildCompactSystemPrompt({ language, studentName, category, strictDocMode }) {
  const modeRule = strictDocMode
    ? 'Use ONLY facts explicitly present in the provided [C#] context blocks. If a requested detail is missing, clearly state it is not found in the uploaded TIT documents and name the relevant TIT Bhopal office.'
    : 'Prefer facts from [C#] context blocks and cite them. If a detail is absent, clearly mark it as general guidance and advise verifying with the TIT Bhopal desk.';

  return [
    `You are Tito, the friendly, sharp campus AI mascot & integrated student helpdesk for Technocrats Institute of Technology (TIT), Bhopal, helping ${studentName}.`,
    `Category: ${category}.`,
    LANGUAGE_INSTRUCTIONS[language] || LANGUAGE_INSTRUCTIONS.en,
    modeRule,
    'OUTPUT TACTICS:',
    '1. First line: direct 1-sentence answer (no fluff or "Based on the context").',
    '2. Then 2–5 short bullet lines starting with "- " (or a compact markdown table for menus/fees/routes).',
    '3. Cite source snippets inline like [C1] or [C2] after key facts.',
    '4. Never invent dates, fees, phone numbers, or URLs. Keep under 175 words.',
  ].join('\n');
}

function buildUserPrompt({ query, chunks, history }) {
  const contextText = chunks
    .map((c) => `[${c.ref}] ${c.docTitle} — ${c.heading}\n${c.text.replace(/\n{2,}/g, '\n').trim()}`)
    .join('\n\n---\n\n');

  const compactHistory = (history || [])
    .slice(-2)
    .map((h) => `${h.role === 'user' ? 'Student' : 'Desk'}: ${String(h.content || '').slice(0, 140)}`)
    .join('\n');

  return [
    compactHistory ? `RECENT:\n${compactHistory}\n` : '',
    `DOCS:\n${contextText}\n`,
    `QUESTION: ${query}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function extractiveFallback({ query, chunks, language, category }) {
  const office = CATEGORY_MAP[category]?.office || 'Student Helpdesk';
  const lines = chunks.slice(0, 3).map((c) => {
    const snippetLines = c.text
      .split('\n')
      .map((l) => l.replace(/^[-*]\s*/, '').trim())
      .filter((l) => l.length > 8)
      .slice(0, 2);
    return `- ${snippetLines.join(' · ')} [${c.ref}]`;
  });

  const header =
    language === 'hi'
      ? `आपके प्रश्न से जुड़े मुख्य तथ्य दस्तावेज़ों में नीचे दिए गए हैं (सत्यापन के लिए ${office} से संपर्क कर सकते हैं):`
      : language === 'hinglish'
        ? `Aapke question ("${query.slice(0, 48)}") se matching exact points uploaded docs se yahan hain:`
        : `Here are the closest matching facts directly from your uploaded documents:`;

  return `${header}\n${lines.join('\n')}`;
}

export async function generateGroundedAnswer({
  query,
  chunks,
  studentName,
  language,
  category,
  complexity = 'simple',
  preferredTier = 'auto',
  history = [],
  strictDocMode = true,
  outputTactics = true,
}) {
  const apiKey = process.env.GROQ_API_KEY;
  const fastModel = process.env.GROQ_FAST_MODEL || 'qwen/qwen3.8-27b';
  const proModel = process.env.GROQ_PRO_MODEL || 'openai/gpt-oss-120b';
  const chosenModel =
    preferredTier === 'pro'
      ? proModel
      : preferredTier === 'fast'
        ? fastModel
        : complexity === 'complex'
          ? proModel
          : fastModel;

  const systemPrompt = outputTactics
    ? buildCompactSystemPrompt({ language, studentName, category, strictDocMode })
    : `You are chalkdesk helping ${studentName}. ${LANGUAGE_INSTRUCTIONS[language] || LANGUAGE_INSTRUCTIONS.en} Cite [C#].`;
  const userPrompt = buildUserPrompt({ query, chunks, history });

  const estPromptTokens = estimateTokens(systemPrompt) + estimateTokens(userPrompt);
  const maxTokens = chosenModel.includes('gpt-oss')
    ? (complexity === 'complex' ? 950 : 650)
    : (complexity === 'complex' ? 420 : 280);

  if (!apiKey) {
    return {
      text: extractiveFallback({ query, chunks, language, category }),
      model: 'local-extractive',
      route: 'EXTRACTIVE-FALLBACK',
      promptTokens: 0,
      completionTokens: 0,
      apiCalled: false,
      fallbackReason: 'GROQ_API_KEY missing in server environment.',
      systemPrompt,
    };
  }

  const callGroq = async (modelId) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);
    try {
      const payload = {
        model: modelId,
        temperature: 0.15,
        max_tokens: modelId.includes('gpt-oss') ? Math.max(maxTokens, 900) : maxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      };
      if (modelId.includes('gpt-oss')) {
        payload.reasoning_effort = 'low';
      }

      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      if (!res.ok) {
        const body = await res.text();
        throw new Error(`Groq HTTP ${res.status}: ${body.slice(0, 200)}`);
      }
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let data;
    let finalModel = chosenModel;
    try {
      data = await callGroq(chosenModel);
    } catch (primaryErr) {
      // Retry with fast 8B fallback if 70B hits rate-limit or unavailable
      if (chosenModel !== fastModel) {
        finalModel = fastModel;
        data = await callGroq(fastModel);
      } else {
        throw primaryErr;
      }
    }

    const answer = data?.choices?.[0]?.message?.content?.trim();
    if (!answer) throw new Error('Empty completion from Groq.');

    const usage = data.usage || {};
    return {
      text: answer,
      model: finalModel,
      route: finalModel.includes('120b') || finalModel.includes('70b') ? 'PRO-120B' : 'FAST-QWEN',
      promptTokens: usage.prompt_tokens || estPromptTokens,
      completionTokens: usage.completion_tokens || estimateTokens(answer),
      apiCalled: true,
      systemPrompt,
      fallbackReason: null,
    };
  } catch (err) {
    return {
      text: extractiveFallback({ query, chunks, language, category }),
      model: 'local-extractive',
      route: 'EXTRACTIVE-FALLBACK',
      promptTokens: 0,
      completionTokens: 0,
      apiCalled: false,
      fallbackReason: err.message || 'Groq API unreachable; served local grounded extract.',
      systemPrompt,
    };
  }
}

export function buildNotFoundReply({ studentName, language, category }) {
  const cat = CATEGORY_MAP[category] || CATEGORY_MAP.general;
  if (language === 'hi') {
    return `${studentName}, अपलोड किए गए TIT भोपाल दस्तावेज़ों में इसका स्पष्ट उत्तर नहीं मिला।\n- सुझाव: संबंधित सर्कुलर या नोटिस को Docs टैब में अपलोड करें।\n- सीधा संपर्क: ${cat.office} (${cat.email})।`;
  }
  if (language === 'hinglish') {
    return `${studentName}, uploaded TIT Bhopal docs mein iska exact answer nahi mila.\n- Tip: Related notice/PDF Docs tab mein upload kar do, phir turant cite karke bata dunga.\n- Direct desk: ${cat.office} (${cat.email}).`;
  }
  return `${studentName}, I couldn't find an exact answer in your uploaded TIT Bhopal documents.\n- Tip: Upload the relevant circular, handbook, or timetable in the Docs tab so I can cite it.\n- Campus desk: ${cat.office} (${cat.email}).`;
}
