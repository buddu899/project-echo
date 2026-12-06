# Project Echo — Organizational Memory Agent

Echo is a Codex-style workspace for organizational memory: a conversation area, source-aware context panel, knowledge base, relationship view, analytics, and a visible activity log. It is scoped to the TRIVORA 2026 brief and the supplied technology stack.

## Core flows in the prototype

- Ingest PDF, TXT, Markdown, CSV, or pasted notes; PDF passages retain their page number.
- Split source text into overlapping chunks and store source metadata and extracted knowledge.
- Ask natural-language questions and see a cited answer built from retrieved passages.
- Answer clearly general questions with a linked Wikipedia reference when workspace records do not cover the topic.
- Find forgotten knowledge by comparing a current issue with historical records.
- Surface relationships and superseded decisions; relationships are reviewable suggestions.
- Validate generated citation IDs against the evidence that was actually retrieved.
- Keep project-memory and forgotten-knowledge answers grounded in workspace records; abstain when those records do not support an answer.
- Inspect document, chunk, conversation, relationship, and activity data through the workspace/API.
- Use PostgreSQL + pgvector + PostgreSQL full-text search in the full stack. SQLite is only a no-credential local preview fallback.

## Tech stack

- Python 3.11+, FastAPI, Pydantic, SQLAlchemy, Authlib (Google OpenID Connect)
- PostgreSQL + pgvector for the target runtime; `pgvector/pgvector:pg16` in Docker Compose
- React + Vite + Tailwind CSS
- PyMuPDF for page-aware PDF extraction
- Adaption OpenAI-compatible chat completions plus Gemini structured extraction and `gemini-embedding-2` semantic search
- Docker Compose for reproducible local setup

## Quick start — local preview without Docker or API keys

The preview uses SQLite and deterministic keyword retrieval. It produces extractive, cited answers from your records without a model. If a clearly general question has no workspace match, Echo looks up only the extracted public topic on Wikipedia and shows the reference. Project-specific and forgotten-knowledge questions are never sent to Wikipedia. This general-reference path needs an internet connection; it is not a substitute for a generative AI model.

### Start it without Cursor

Extract the ZIP fully to a normal folder first; do not run the app from inside the ZIP preview. Double-click `START_ECHO.bat` in File Explorer. On first run, it detects Python, creates `.venv`, installs backend packages, then starts the local server and opens it in your browser. The ZIP includes a built UI, so Node.js is only needed if the UI build is missing. It tries port 5173 first and checks ports 5174–5180 if needed. The first Python setup needs internet access and can take several minutes. Keep the server window open while using Echo; press **Ctrl+C** there to stop the app. The app and API run in the same process, so there is no separate Vite server to keep alive and closing Cursor does not stop it.

If setup reports that Python is missing, install Python 3.12 from [python.org](https://www.python.org/downloads/windows/), then double-click `START_ECHO.bat` again. If setup reports that Node/npm is missing, install the current LTS version from [nodejs.org](https://nodejs.org/) and retry.

The local launcher always uses SQLite and fictional sample records. By default, it uses the no-key demo answer mode and allows access only through the local computer; Google credentials are not required for this local preview. If you explicitly configure an AI provider and key in `.env`, the launcher uses that provider and may consume its credits. The API docs are at `http://localhost:5173/docs` while the server is running.

### Developer mode

For code changes, install dependencies once and use the Vite development server with its separate API server:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
cd frontend
npm.cmd install
npm.cmd run dev
```

In another terminal, from the project root:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --app-dir backend
```

## Full stack — PostgreSQL + pgvector

Install Docker Desktop, then run:

```powershell
Copy-Item .env.example .env
docker compose up --build
```

Open `http://localhost:5173`. The local Compose ports bind to localhost and Google sign-in is off by default for this preview. The first start enables the PostgreSQL `vector` extension, creates tables, and loads six fictional sample records. PostgreSQL full-text search runs immediately; vector ranking activates after an embedding provider is configured and records are indexed. `docker compose down -v` deletes the local database volume and should only be used when you intend to reset local data.

## Publish this folder to GitHub

This folder is the app repository. Push the source code, but do not commit `.env`, passwords, API keys, association source documents, or local database files. The `.gitignore` excludes local secrets, databases, logs, virtual environments, and generated frontend assets.

1. On GitHub, create a new **private** repository named `project-echo` (do not add a README, license, or `.gitignore` there).
2. Open PowerShell in this folder and run:

   ```powershell
   git init
   git add .
   git commit -m "Prepare Project Echo prototype"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/project-echo.git
   git push -u origin main
   ```

   Replace `YOUR-USERNAME` with your GitHub username. GitHub may open a browser sign-in prompt.

## Deploy a demo on Render

The root `Dockerfile` builds the React UI and runs it with the FastAPI API in one service. `render.yaml` describes that service and a PostgreSQL database with pgvector support. The hosted configuration starts with an empty workspace (`SEED_DEMO_DATA=false`) and enables Google sign-in. Local preview keeps fictional examples and does not require Google sign-in. The hosted Blueprint wires Adaption for grounded chat and Gemini for source extraction and semantic embeddings; add both provider keys as Render secrets.

1. Sign in to Render with GitHub and choose **New → Blueprint**.
2. Select the `project-echo` GitHub repository and deploy its `render.yaml` Blueprint.
3. Wait for the web service and database to finish provisioning, then open the service's `onrender.com` URL. Check `/api/health` if you need to confirm startup.
4. The Blueprint prompts for `LLM_API_KEY` (Adaption), `GEMINI_API_KEY`, the Google OAuth client ID/secret, and `GOOGLE_ALLOWED_EMAILS`. Add the exact Render callback URI to your Google OAuth client after the Render service URL is assigned. Gemini embeddings use 384 dimensions so they match the existing PostgreSQL vector column. Never put credentials in the repo, ZIP, or `render.yaml`.

The included Blueprint chooses Render's free plans for a hackathon preview. Render free web services sleep after 15 minutes idle, so the first request may take about a minute to wake. Free Render Postgres is limited to 1 GB and expires 30 days after creation; upgrade the database before relying on it for long-term records. Check [Render's current free-plan limits](https://render.com/docs/free) before deploying, since plan details can change.

**Privacy boundary:** Render blocks workspace access until Google OAuth credentials and an email allowlist are configured. Each allowed account shares the same workspace and has the same permissions; there are no roles or per-user data partitions. Keep the allowlist limited to trusted association members. The upload flow saves extracted text and passages in Postgres; it does not retain the original file as a downloadable attachment.

## Connect AI when ready

You do not need a separate model-provider API account to use the GitHub Copilot SDK path, but a GitHub account by itself is not enough: enable an eligible Copilot plan first. Copilot Free currently has limited AI credits and model access. The SDK is configured through `LLM_PROVIDER=copilot_sdk`; authenticate its runtime with the GitHub account that has Copilot enabled. Check the current Copilot SDK authentication instructions before a cloud demo.

For local Adaption chat, copy `.env.example` to `.env` and set `LLM_PROVIDER=openai_compatible`, `LLM_BASE_URL=https://api.prod.adaptionlabs.ai/api/v1`, `LLM_MODEL=qwen3.5-397b`, and `LLM_API_KEY` to your Adaption API key. Set `GEMINI_API_KEY` to your Gemini API key to enable metadata extraction and semantic embeddings. The Gemini and Adaption keys are separate secrets and neither is included in this ZIP. The local launcher reads these settings while keeping Google sign-in disabled for local preview.

For this prototype, set `GEMINI_API_KEY` to enable Gemini structured extraction and `gemini-embedding-2` semantic embeddings. `EMBEDDING_PROVIDER=gemini`, `EMBEDDING_MODEL=gemini-embedding-2`, and `EMBEDDING_DIMENSIONS=384` are already configured. Gemini query and document prefixes follow its retrieval guidance. Keep keys only in `.env` or Render secret settings; `.env` is git-ignored.

Adaption handles generated answers. Gemini handles structured extraction and embeddings. If either provider key is missing, the app degrades gracefully: it keeps source text and lexical search available and labels model answers as preview mode.

## Configure Google sign-in

Render requires an authenticated Google session for workspace APIs. The local launcher and localhost Docker Compose preview do not require sign-in. The hosted app uses OpenID Connect with Authlib, requests only `openid email profile`, verifies the returned email, and stores a signed, HTTP-only session cookie. In Render, access is denied until at least one `GOOGLE_ALLOWED_EMAILS` address is configured. Documents are either **shared** or **private to their owner**, and users have roles (admin / member / viewer) — see *Advanced features* below.

1. In [Google Cloud Console](https://console.cloud.google.com/), create/select a project and configure the OAuth consent screen. While the app is in testing, add your Google account as a test user.
2. Create an OAuth client ID with application type **Web application**.
3. Add these local **Authorized redirect URIs** (the launcher uses the first free port in this range):

   ```text
   http://localhost:5173/api/auth/google/callback
   http://localhost:5174/api/auth/google/callback
   http://localhost:5175/api/auth/google/callback
   http://localhost:5176/api/auth/google/callback
   http://localhost:5177/api/auth/google/callback
   http://localhost:5178/api/auth/google/callback
   http://localhost:5179/api/auth/google/callback
   http://localhost:5180/api/auth/google/callback
   ```

4. The `START_ECHO.bat` local preview bypasses Google sign-in by design. If you want to test local OAuth instead, copy `.env.example` to `.env`, set `REQUIRE_GOOGLE_AUTH=true`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_ALLOWED_EMAILS` (comma-separated exact email addresses). Keep `SESSION_COOKIE_SECURE=false` locally. Leave `GOOGLE_REDIRECT_URI` blank so the app uses the current local port. The `.env` file is excluded from Git.
5. For Render, the Blueprint prompts for the client ID, client secret, and allowlisted email. After the Render service gets its URL, add `https://YOUR-SERVICE.onrender.com/api/auth/google/callback` to the OAuth client's Authorized redirect URIs. Render generates `SESSION_SECRET` and enables secure cookies. If you set a custom `GOOGLE_REDIRECT_URI`, it must exactly match that URI.

Never commit the OAuth client secret. Google OAuth verifies who signed in; it does not create separate association workspaces or per-user permissions. The allowlisted accounts can all read and change the same workspace data.

## Demo script

1. Ask: “What is the current retry rule? Include the older proposal that was replaced.”
2. Click `[E1]` / `[E2]` citations and inspect the exact source passages.
3. Switch the composer to **Find forgotten knowledge**. Enter: “Our billing worker fails its first request after sitting idle overnight. Have we encountered anything similar before?”
4. Show the historical Atlas incident and its relationship to the Billing issue.
5. Ask an unsupported question and show the abstention state.
6. Open Knowledge base, Knowledge graph, Analytics, and Activity log.

The evaluation scenarios are in `evaluation/echo_eval.json` (10 cases covering retrieval, citations, historical discovery, supersession, and abstention).

## Evaluation

Run from the repository root after installing backend dependencies:

```powershell
pytest
python backend\evaluate.py --in-process
```

The evaluation set records expected source titles. For a model-connected run, also review citation validity, abstentions, and discovery explanations against those cases; generated answers should not be judged only by whether they sound plausible.

## Deployment boundary

Render is selected in `render.yaml`, and the app is containerized, but it has not been deployed from this workspace. A judge-facing deployment still needs your Render account to provision the service and PostgreSQL database, plus your Adaption key and Google OAuth settings in Render's secret fields. The embedding API is not selected yet. Do not put a personal GitHub/Copilot token in a public repository or shared server environment.

## Known prototype limits

- Google-authenticated sessions and a Render email allowlist. Roles (admin/member/viewer) and per-user private spaces are enforced server-side on retrieval, graph, timeline, digest, conversations and the source viewer. Still a single organization per deployment (no multi-tenant separation) and no per-document sharing lists.
- SQLite preview has no pgvector; it is explicitly for local development only.
- The default preview embedding provider is `none`; vector recall requires the configured hosted embedding endpoint.
- A relationship confidence is a review cue, not proof that records are causally related.
- The full deployment still needs durable object storage for large original files, retention controls, and a selected cloud host.

## Advanced features

| Feature | Where |
| --- | --- |
| Voice questions + spoken answers (browser SpeechRecognition / speechSynthesis, no keys) | mic button and "Voice replies" chip in the composer; 🔊 Listen on each answer |
| Interactive knowledge graph (people, projects, decisions, incidents; animates for the sources of the current answer) | right panel and *Knowledge graph* view, `GET /api/graph` |
| Clickable citations → source viewer with the exact retrieved passage and best-matching sentence highlighted | click any `[E1]` chip, `GET /api/sources/{id}` |
| Forgotten-knowledge daily digest | welcome screen, `GET /api/digest` |
| Decision timeline with replay and supersession chains | *Timeline* view, `GET /api/timeline` |
| Confidence badges (score, reasons, missing evidence) stored with each answer | under every answer, `confidence` in `POST /api/ask` |
| Slack export / live Slack, .eml / .mbox / IMAP ingestion, plus fictional sample data | *Connectors* view, `POST /api/ingest/*` |
| Roles and private spaces | `ADMIN_EMAILS`, `VIEWER_EMAILS`, `visibility` on every source |

### Roles and private spaces

- **admin** – everything, including deleting shared sources and resetting the demo. **member** – add/import sources, delete their own. **viewer** – read-only.
- Every source is `workspace` (shared) or `private` (only its owner). Private sources never appear in another user's answers, citations, graph, timeline, digest or source viewer, and the activity log records them without titles. Conversations belong to the user who started them.
- Auto-detected relationships involving a private source are only shown to users who can see both ends.
- `DEMO_AUTH=true` (set by `START_ECHO.bat`, ignored on Render) adds Alice/Bob/Carol sign-in so you can demo this without Google.

### Connectors

- **Slack export**: upload the standard export `.zip`; one document per channel per day, user mentions and links cleaned, authors become people in the graph.
- **Slack live**: set `SLACK_BOT_TOKEN` (scopes `channels:history`, `channels:read`, `users:read`).
- **Email**: upload `.eml`/`.mbox`, or set the `EMAIL_IMAP_*` variables (read-only fetch; use an app password). Emails default to private.
- Re-importing is idempotent (duplicates are skipped by external id).
- "Load sample Slack + email" adds fictional data that shows shared vs private documents.

### Notes on the new features

- Confidence is a transparent heuristic (term coverage, retrieval strength, corroboration, citations, superseded evidence), not a calibrated probability.
- Relationship auto-detection and the digest use vocabulary overlap (and embeddings for retrieval when configured); results are suggestions to review.
- Existing databases are upgraded in place on startup (new columns are added automatically).
- Rebuild the UI after pulling these changes: `cd frontend && npm install && npm run build` (the Windows launcher does this automatically when `frontend/dist` is missing).
