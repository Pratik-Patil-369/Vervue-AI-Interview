<p align="center">
  <img src="docs/images/logo.png" alt="Vervue — AI Video Interviewer" width="420" />
</p>

# Vervue — AI Video Interviewer

**Live App:** https://vervue-frontend.onrender.com  
**Backend API / Docs:** https://vervue-ai-interview.onrender.com/docs

**Vervue** is a full-stack AI Video Interviewer for conducting structured, resume-aware mock interviews. It pairs a modular React + TypeScript candidate UI with a FastAPI backend, PyMuPDF resume parsing, Gemini / OpenAI-compatible question generation and evaluation, neural TTS (`edge-tts`), SQLite persistence, and an optional LiveKit + Beyond Presence live video avatar worker.

## Screenshots

### Home & 1-Click Demo
![Vervue Home](docs/images/home.jpg)

### Interview Room (Demo Avatar + Neural Voice)
![Vervue Demo Interview Room](docs/images/demo-room.jpg)

### Interview Room (Live Beyond Presence Video Avatar)
![Vervue Live Avatar](docs/images/live-avatar.jpg)

## Features
- **Candidate Setup & Resume Parsing**: Role, job description, and PDF/TXT resume upload parsed with PyMuPDF.
- **1-Click Demo Interview**: Launch a pre-configured sample interview (*Try demo interview*) or pre-fill the setup form (*Load demo example*) to test immediately.
- **AI Question Generation & Evaluation**: Powered by Gemini (`gemini-2.5-flash` via OpenAI-compatible API) or any OpenAI-compatible endpoint, with a deterministic local fallback.
- **Voice Input & Neural TTS**: Browser speech-to-text with live interim progress (`useSpeechRecognition`) and free `edge-tts` (`en-US-AndrewNeural`) question read-aloud in demo mode.
- **Live Video Avatar**: Optional LiveKit + Beyond Presence worker (`backend/agent.py`) synced with the exact on-screen interview questions.
- **Evaluation Report & Persistence**: Per-question scores, actionable feedback, and SQLite storage.

## Quick start (Docker)
1. Copy `.env.example` to `.env` and add your API credentials (`OPENAI_API_KEY` / Gemini key, and optionally LiveKit + Beyond Presence).
2. Run:
   ```bash
   docker compose up --build
   ```
3. Open http://localhost:5173. API docs: http://localhost:8000/docs.

## Local development
Backend:
```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Frontend:
```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0
```

Live avatar worker (optional):
```bash
cd backend
pip install -r requirements-avatar.txt
python agent.py dev
```

## Project Structure
```text
frontend/src/
  api/                  # HTTP client, interview & avatar/TTS API calls
  components/           # AppHeader, AppFooter
  config/               # Environment-backed frontend configuration
  data/                 # Demo interview candidate & sample resume
  hooks/                # Speech recognition hook with live interim text
  types/                # Shared TypeScript interfaces
  App.tsx               # Page composition & interview flow
  styles.css            # Global theme & layout styles

backend/app/
  routers/              # FastAPI route groups (interviews, avatar/TTS)
  config.py             # Environment settings
  database.py           # SQLAlchemy engine & session lifecycle
  models.py             # SQLite models (Interview, Answer)
  schemas.py            # Pydantic request/response schemas
  services.py           # Question generation & answer evaluation
  main.py               # FastAPI app assembly
backend/agent.py        # LiveKit + Beyond Presence avatar worker
```

## API overview
- `GET /health`
- `POST /api/interviews` (multipart form: `candidate_name`, `role`, `job_description`, `resume`)
- `GET /api/interviews/{id}`
- `POST /api/interviews/{id}/next-question`
- `GET /api/interviews/{id}/current-question`
- `POST /api/interviews/{id}/answers`
- `POST /api/interviews/{id}/finish`
- `GET /api/interviews/{id}/report`
- `POST /api/livekit/token`
- `POST /api/tts`

## Important limitations
Vervue is a functional MVP for interview practice and coaching, not a validated HR hiring assessment system. Add authentication, authorization, rate limiting, retention controls, and a production database before public deployment.
