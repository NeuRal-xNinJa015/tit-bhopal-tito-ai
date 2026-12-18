# TIT Bhopal · Tito AI Helpdesk (`chalkdesk`)

A minimalist neo-brutalist student query resolution chatbot tailored for **Technocrats Institute of Technology (TIT), Bhopal**, powered by **Groq LPU** (`qwen/qwen3.8-27b` + `openai/gpt-oss-120b`), featuring the interactive **Tito** robot mascot, a live multi-stage thinking UI, `Ctrl+K` command palette, and **22 pre-loaded TIT Bhopal documents** across **English, हिन्दी, and Hinglish**.

## What's Inside
- **22 TIT Bhopal Demo Knowledge Docs** (`server/services/seedData.js`, auto-migrating via `SEED_VERSION = 2` while preserving user uploads): Campus Wings (Main/Excellence/Science/Advance), MP DTE Admissions, B.Tech/PG/Pharmacy guides, Fee Structure & Installments, RGPV Exams & 75% Attendance & CGPA×10, Academic Calendar, Daily Timetable, Hostel BH1–BH3 / GH1–GH2, Mon–Sun Mess Menu, T&P Placements, MMVY Medhavi & MP Post-Matric Scholarships, Faculty/HOD Directory, Library & IEEE/NPTEL, 10 Bhopal Bus Routes, Clubs & TechnoCrats Fest, ERP/Wi-Fi/Email, Bonafide/TC/NOC, Anti-Ragging/Medical, Dress Code/Uniform, Incubation Hub, and Hinglish/Hindi Mega FAQ.
- **Interactive Tito Mascot & Thinking UI**: Cursor-tracking SVG robot mascot reacting across `idle`, `thinking`, `listening`, `happy`, `guard`, and `error` moods, clickable campus tips, and an animated 3-stage reasoning stepper with live timer & shimmer preview.
- **Full Chatbot & Micro-Interactions**: Multi-thread history, voice I/O (`hi-IN`/`en-IN`), paperclip doc attach, clickable `[C#]` citations with pulse highlight, Edit/Regenerate/Stop, Thumbs Up/Down feedback, `Auto / 27B Fast / 120B Deep` tier toggle, `Ctrl+K` Command Palette, Export `.md`/`.csv`, and Printable Escalation QR Pass.

## Core Architecture (3 Pillars)

### 1. Universal Document Ingestion (`Docs` tab)
Upload any college document format — **PDF, DOCX, XLSX, XLS, CSV, TSV, JSON, MD, TXT, HTML, XML, YAML**, or **scanned notice photos (PNG/JPG/WEBP via Groq Qwen 3.8 27B Vision OCR)** — or enter structured key-value facts manually.
- Auto-classifies category & document type
- Extracts dates, fee amounts (`₹`), emails, phones, and section headings
- Splits content into section-aware overlapping chunks with **SHA-256 deduplication**
- Pre-loads **8 sample college docs** on first boot (marked `SAMPLE`, deletable or resettable anytime)

### 2. Grounded Output Handling (`Chat` tab)
Answers strictly from top retrieved `[C#]` snippets with proven output tactics:
- **Grounding Lock**: cites exact chunks inline (`[C1]`, `[C2]`) and refuses to hallucinate missing rules
- **Inverted Pyramid**: direct 1-line answer followed by 2–5 short bullet points
- **160-word crisp cap** + language mirror (English / हिन्दी / Hinglish)
- **Live Proof Drawer ("See the math")**: exact prompt/completion tokens, % saved vs full KB, routing trace, and source chunk previews
- **Printable Escalation QR Pass**: generates a signed QR card pointing students to the right campus office when docs don't cover a request

### 3. Pre-Flight Exception Handling & Token Optimization (`Guardrails` tab)
Runs locally before spending any Groq tokens:
- **8-Category Taxonomy**: `admissions`, `fees`, `exams`, `timetable`, `hostel`, `scholarships`, `faculty`, `library` (+ `general`)
- **Zero-Token Guardrails**: intercepts greetings, thanks/farewells, empty/symbol spam, oversized messages (>1,200 chars), off-topic queries (weather/cricket/movies), prompt injections, and unsafe requests
- **Ambiguity Clarification**: vague prompts like `"deadline?"` or `"last date?"` return quick clickable disambiguation chips locally
- **Normalized Response Cache**: identical normalized queries return instantaneously at `0` tokens
- **Tiered Groq Routing**: `qwen/qwen3.8-27b` for fast lookups (low latency, zero hidden reasoning overhead); `openai/gpt-oss-120b` for complex/multi-rule/Hindi queries (automatic fallback to Qwen 27B or local extractive snippet if Groq is unavailable)
- **2-Turn History Cap** + **Dry-Run Triage Simulator** (0 tokens spent)

## Live Demo (GitHub Pages)
- **URL**: https://neural-xninja015.github.io/tit-bhopal-tito-ai/
- Runs in **zero-key browser static mode** (all 22 TIT Bhopal docs, guardrails, cross-lingual BM25 retrieval, QR pass generator, and optional browser-only BYOK Groq key in the Guardrails tab — zero API keys committed).

## Running Locally (Full-Stack Groq LPU)

```bash
# 1. Install packages
npm install

# 2. Configure .env (copy from .env.example if needed)
# GROQ_API_KEY=your_groq_api_key_here

# 3. Build frontend and run unified server (API + UI on http://localhost:3005)
npm run build
npm start
```

For separate live dev mode:
```bash
# Terminal 1 (API server on :3005)
npm run dev

# Terminal 2 (Vite client with HMR on :5173)
npm run dev:client
```

## Security Note
Never commit `.env` or share your live Groq API key publicly. Rotate keys from the Groq console if exposed.
