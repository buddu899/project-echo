# Third-party tools and AI disclosure

## Current prototype

- **Python / FastAPI / Pydantic / SQLAlchemy** — API, validation, persistence, and typed request/response contracts.
- **PostgreSQL + pgvector** — planned primary cloud datastore and vector index; Docker Compose includes a pgvector-enabled PostgreSQL service.
- **SQLite** — local fallback only when no PostgreSQL URL is configured; it supports the preview flow without vector search.
- **Authlib / Google OpenID Connect** — verifies Google sign-in and the verified email claim. Echo stores only the account subject, email, display name, and picture URL in a signed session cookie; OAuth tokens are not persisted.
- **PyMuPDF** — extracts PDF page text and page numbers.
- **React / Vite / Tailwind CSS** — browser workspace and styling system.
- **GitHub Copilot SDK** — optional answer generation when a Copilot plan is enabled and the runtime is authenticated.
- **Adaption OpenAI-compatible API** — hosted chat completion for source-grounded answers; the Adaption key stays server-side in `LLM_API_KEY`.
- **Google Gemini API** — structured metadata extraction from uploaded source text and 768-dimensional `gemini-embedding-2` vectors for semantic retrieval; the Gemini key stays server-side in `GEMINI_API_KEY`.
- **Demo mode** — retrieval-only response path for development before a model is connected. It is labeled as a preview and is not presented as generated AI.
- **Wikipedia REST/Action APIs** — optional fallback for clearly general-knowledge questions that have no workspace match. Only the extracted topic is sent; project-specific questions are not sent. Echo shows the article link with the answer. Wikimedia requires an identifying User-Agent and applies API usage limits.

## Data handling

The included demo records are fictional. Uploaded documents are sent to the configured app backend for extraction and storage. With Gemini configured, source text (up to 12,000 characters for metadata extraction) and individual chunks are sent to Gemini; user search queries are also sent to Gemini to create search embeddings. With Adaption configured, the question and selected source passages are sent to Adaption to generate the answer. For general-reference lookups, only the extracted public topic is sent to Wikimedia. Google receives the standard OpenID Connect sign-in request for the requested `openid`, `email`, and `profile` scopes. Configure this consciously and do not upload confidential records without authorization.
