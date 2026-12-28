# Scholytics

[![CI Pipeline](https://github.com/Viper396/Scholytics/actions/workflows/ci.yml/badge.svg)](https://github.com/Viper396/Scholytics/actions/workflows/ci.yml)

[Ranking benchmark](#ranking-benchmark) · [Architecture](#architecture--system-design) · [Local setup](#local-setup--development)

Search arXiv by topic, narrow results by year and subject, and compare methods across two to four papers. Scholytics ranks candidates with local embeddings and streams a synthesis of up to five abstracts with links back to the source papers.

Production runs Next.js on Vercel and FastAPI on Render with Pinecone and Groq-hosted GPT-OSS 20B. Local development defaults to ChromaDB. [Deployment configuration](render.yaml) · [Indexing logic](backend/services/ingestion.py) · [Citation validation](backend/services/summarizer.py)

![Scholytics discovery screen with search filters and six illustrated research topics](docs/discovery.png)

## Try a literature review

1. Choose **Efficient vision transformers** or enter a research question. Set filters before searching.
2. Select **Generate synthesis** to see the evidence behind the overview. Citation validation checks that source numbers exist in the retrieved set. It does not verify the claims themselves.
3. Add papers to **Graph** to explore shared authors and categories, or use **Compare** for a side-by-side analysis.
4. Save papers and choose **Saved → Export BibTeX** to download a bibliography. The reading list stays in your browser.

## Ranking benchmark

Open **Rankings** in the app to change metrics, sort papers by method and inspect the grading notes. The page ships with a [recorded snapshot](frontend/app/rankings/snapshot.json) and works while the API is starting.

| Ranking method | Mean nDCG@5 | Precision@5 | Recall@5 |
| --- | ---: | ---: | ---: |
| Dense cosine similarity | 0.8889 | 0.725 | 0.944 |
| BM25 | 0.9209 | 0.750 | 0.975 |
| Reciprocal rank fusion | 0.9297 | 0.750 | 0.975 |

The hybrid ranker tied BM25 on precision and recall but placed relevant papers slightly higher on average. On the transformers query, it moved *Attention Is All You Need* from second in dense search to first. On graph learning, dense search scored higher than hybrid (0.836 vs 0.782 nDCG@5).

**Scope.** The [dataset](evaluation/dataset.json) contains eight queries, each with eight graded candidates, spanning 33 unique papers. The same queries informed tuning. These are descriptive results for fixed pools, with no held-out evaluation or measurement of live arXiv coverage. The snapshot builds a fresh BM25 index per pool and uses exact cosine similarity for the dense baseline.

**Why leave the cross-encoder off?** In a [separate reranker experiment](evaluation/results/reranker_benchmark_results.json), nDCG@3 rose from 0.888 to 0.904, while nDCG@5 fell from 0.926 to 0.920. Peak process memory reached 860 MB during inference, exceeding the 512 MB deployment budget. The production configuration keeps reranking disabled.

<details>
<summary>Inspect the explorer and reproduce the scores</summary>

![Ranking explorer showing the transformers query](docs/rankings.png)

From the repository root with backend dependencies installed, run the following commands. The first run downloads the FastEmbed model if it is missing.

```bash
python -m evaluation.ranking_snapshot
python -m pytest backend/tests/test_evaluation.py -q
```

The [benchmark](evaluation/ranking_snapshot.py) embeds titles and abstracts with BAAI/bge-small-en-v1.5, computes cosine similarity, and combines the two rankings with equal weights and RRF smoothing of 10. Grade 2 or 3 counts as relevant for precision and recall. nDCG uses all four grades. Each query contributes equally to the mean.

CI replays the recorded dense scores through the keyword, fusion and metric code without downloading model weights. Regenerate the snapshot when changing the dataset, model or scoring logic.

</details>

## Architecture & System Design

```mermaid
flowchart TD
    User([User / Browser])
    
    subgraph Frontend [Next.js 14 App Router & D3]
        UI[Search & Reading List UI]
        GraphView[D3 Force Graph Visualizer]
        NextProxy[Next.js API Proxy /api/*]
    end

    subgraph Backend [FastAPI Backend]
        Health[Health & Readiness /health/ready]
        SearchRouter[Search Router /api/search]
        SynthRouter[Synthesis Streamer /api/search/synthesize]
        PaperRouter[Papers Router /api/papers/*]
        GraphRouter[Graph Router /api/graph]
        
        ArxivClient[arXiv Client with Backoff]
        Embedder[FastEmbed BAAI/bge-small-en-v1.5]
        VectorStoreInterface[VectorStore Abstraction Layer]
        ChromaAdapter[ChromaDB Ephemeral Adapter]
        PineconeAdapter[Pinecone Serverless Adapter]
        Summarizer[Groq LLM openai/gpt-oss-20b]
    end

    UpstreamArxiv[(arXiv Public API)]
    UpstreamGroq[(Groq Cloud API)]
    PineconeCloud[(Pinecone Serverless Index)]

    User <--> UI
    User <--> GraphView
    UI & GraphView --> NextProxy
    NextProxy --> SearchRouter & SynthRouter & PaperRouter & GraphRouter
    
    SearchRouter --> ArxivClient
    ArxivClient <--> UpstreamArxiv
    SearchRouter --> Embedder --> VectorStoreInterface
    VectorStoreInterface --> ChromaAdapter
    VectorStoreInterface --> PineconeAdapter <--> PineconeCloud
    SynthRouter --> Summarizer <--> UpstreamGroq
    PaperRouter --> Summarizer
```

### Request Flow: Discovery, Ingestion & Retrieval

Scholytics separates **Discovery**, **Ingestion**, and **Retrieval** into three decoupled stages to eliminate redundant computation and prevent re-embedding identical candidate papers on repeated searches:

1. **Discovery (arXiv)**: When a query is submitted, the FastAPI backend fetches matching candidate papers from arXiv via `arxiv.Client` with bounded page sizes, exponential retry backoff, and category/date filtering.
2. **Change Detection & Deduplication (Ingestion Service)**: Discovered papers are normalized to canonical arXiv IDs. The ingestion service queries the persistent vector store (`fetch_records`) to inspect existing records:
   - Papers matching stored version and SHA-256 content fingerprints are **skipped** — embedding is avoided entirely.
   - New or updated papers (e.g. revision `v2` or modified abstract) are claimed through an in-memory concurrency coordinator.
   - Up to a bounded batch ($\le 10$ papers per user request) are embedded in memory with FastEmbed (`BAAI/bge-small-en-v1.5`, 384 dimensions) and upserted into Pinecone/Chroma.
3. **Hybrid Retrieval & Reciprocal Rank Fusion (RRF)**: The user's query is routed simultaneously to:
   - **Dense Retrieval**: Encodes query via FastEmbed and ranks vectors by cosine similarity.
   - **Keyword Retrieval**: Tokenizes query and ranks papers using a local in-memory Okapi BM25+ engine.
   - **Fusion**: Fuses both ranked lists using Reciprocal Rank Fusion (RRF) with tuned parameters ($k=10.0, w_{\text{dense}}=1.0, w_{\text{bm25}}=1.0$), ensuring exact technical terms (e.g. *LoRA*, *DPO*, *ViT*) receive a ranking boost without sacrificing semantic generalization.
   - Exact date boundaries and category criteria are verified at the application level before returning results.
4. **Source-Grounded Topic Synthesis**: Users can request a streaming synthesis of selected papers. The backend initiates a Server-Sent Events (`text/event-stream`) stream powered by Groq (`openai/gpt-oss-20b`), enforcing strict system prompt boundaries and requiring inline `[SOURCE N]` citations mapped to the provided paper abstracts.
5. **Interactive Research Graph**: Selected papers are visualized in an interactive D3 force-directed graph with pan, zoom, node dragging, category color-coding, and relationship filtering.

---

## Paper Ingestion & Corpus Seeding

### CLI Ingestion Script
To seed foundational research topics into the persistent index or perform incremental corpus updates without blocking web request lifecycles:

```bash
# Check current index count and active backend
cd backend
python -m scripts.ingest_corpus --status

# Ingest foundational topics (respects arXiv rate limits with 3s delays)
python -m scripts.ingest_corpus --topics "deep learning transformers" "diffusion models" --max-per-topic 10
```

### Ingestion API Endpoints
- `GET /api/ingest/status`: Returns active backend (`pinecone` or `chroma`) and total vector count.
- `POST /api/ingest`: Triggers bounded incremental ingestion by topic query or explicit arXiv IDs:
  ```json
  {
    "query": "graph neural networks",
    "max_papers": 10
  }
  ```

---

## Pluggable Vector Store Architecture

Scholytics decouples the retrieval and indexing pipeline from concrete vector store technologies via a clean `VectorStore` interface (`backend/db/vector_store.py`):

| Feature | ChromaDB (`ChromaAdapter`) | Pinecone (`PineconeAdapter`) |
| :--- | :--- | :--- |
| **Best For** | Local development, CI/CD, offline testing | Production deployment (Render, Fly.io, etc.) |
| **Storage Model** | In-process `EphemeralClient` | Managed serverless cloud index |
| **Persistence** | Reset on process restart | **Durable** across backend sleeping, restarts, and redeployments |
| **Credentials** | None required | `PINECONE_API_KEY` |
| **Dimension / Metric** | 384 dimensions / Cosine | 384 dimensions / Cosine |
| **Activation** | `VECTOR_STORE_BACKEND=chroma` (default) | `VECTOR_STORE_BACKEND=pinecone` |

### Deterministic Vector IDs & Version Policy
To prevent duplicate vectors for the same logical paper when revised versions are published on arXiv (e.g. `2301.00001v1` vs `2301.00001v2`), vector IDs are deterministically derived by stripping trailing version suffixes into canonical IDs (`2301.00001`). Re-indexing or updating a paper overwrites the existing vector in-place.

---

## Tech Stack

| Layer | Technology | Details |
| :--- | :--- | :--- |
| **Backend Framework** | FastAPI (Python 3.12+) | Async endpoints, Pydantic v2 input validation, CORS protection |
| **Vector Database** | Pinecone & ChromaDB | Pluggable vector store layer supporting both Pinecone serverless and ChromaDB ephemeral |
| **Embeddings** | FastEmbed (`BAAI/bge-small-en-v1.5`) | Fast ONNX-based local inference (384 dimensions, normalized) |
| **LLM Inference** | Groq API (`openai/gpt-oss-20b` / `openai/gpt-oss-120b`) | High-speed inference for summaries, comparisons, and streaming SSE synthesis |
| **Frontend** | Next.js 14 (App Router) + TypeScript | React 18, Tailwind CSS, Server-Sent Events stream parser |
| **Visualization** | D3.js v7 (`d3-force`, `d3-zoom`, `d3-drag`) | Interactive graph with physics simulation, zoom, and node inspector |
| **Testing** | pytest, Jest, React Testing Library | 214 backend unit/integration tests; 27 frontend tests; TypeScript & ESLint validation |

---

## Environment Variables

### Backend Configuration (`.env` in root or backend)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `GROQ_API_KEY` | Yes (for AI) | *None* | Groq API key for LLM paper summaries and synthesis. |
| `GROQ_MODEL` | No | `openai/gpt-oss-20b` | Model name for Groq completions (supports `openai/gpt-oss-20b` and `openai/gpt-oss-120b`). |
| `VECTOR_STORE_BACKEND` | No | `chroma` | Active vector store adapter: `chroma` or `pinecone`. |
| `PINECONE_API_KEY` | If Pinecone | *None* | Pinecone API key (mandatory when `VECTOR_STORE_BACKEND=pinecone`). |
| `PINECONE_INDEX_NAME` | No | `scholytics-papers` | Target index name in Pinecone. |
| `PINECONE_HOST` | No | *None* | Direct data-plane host URL for Pinecone index (optional optimization). |
| `LOCAL_EMBEDDING_MODEL`| No | `BAAI/bge-small-en-v1.5` | FastEmbed model identifier. |
| `USE_HASH_EMBEDDING_FALLBACK` | No | `false` | Enable deterministic hashing fallback only for offline testing. |
| `FRONTEND_ORIGIN` | No | `http://localhost:3000` | Allowed origin for FastAPI CORS middleware. |

### Frontend Configuration (`frontend/.env.local`)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Yes (Prod) | `http://localhost:8000` | Backend API URL used by Next.js API rewrites and direct calls. |

---

## Local Setup & Development

### 1. Prerequisites
- Python 3.11 or 3.12
- Node.js 18+ and npm
- Groq Cloud API key ([console.groq.com](https://console.groq.com/))
- (Optional) Pinecone account ([app.pinecone.io](https://app.pinecone.io/))

### 2. Backend Setup

```bash
# Clone the repository
git clone https://github.com/Viper396/Scholytics.git
cd Scholytics

# Activate virtual environment (Windows PowerShell)
.\.venv\Scripts\Activate.ps1
# Or on Linux / macOS:
# source .venv/bin/activate

# Install dependencies
pip install -r backend/requirements.txt

# Configure environment
cp .env.example .env
# Edit .env and supply your GROQ_API_KEY (and optionally PINECONE_API_KEY)

# Start backend server
cd backend
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

The backend API will be available at `http://localhost:8000`. Interactive documentation is available at `http://localhost:8000/docs`.

### 3. Frontend Setup

```bash
# In a new terminal window:
cd frontend

# Install dependencies
npm install

# Configure environment
cp .env.example .env.local

# Run Next.js development server
npm run dev
```

The user interface will be available at `http://localhost:3000`.

---

## Automated Verification & Testing

### Backend Test Suite
The test suite contains 214 unit and integration tests covering:
- Vector store abstraction contracts (ChromaAdapter and PineconeAdapter).
- Canonical arXiv ID deduplication and version suffix handling.
- Input sanitization and Pydantic validation.
- arXiv retry policies with backoff.
- Embedder normalization and hash fallback.
- Graph edge construction (co-author and same-field).
- SSE streaming synthesis.
- IR benchmark metrics (Precision@K, Recall@K, MRR, nDCG@K).

```bash
# From repository root using the virtual environment:
.\.venv\Scripts\python.exe -m pytest backend/tests -v
```

### Frontend Tests, Type Checking & Linting

```bash
cd frontend
npm test
npm run lint
npm run build
```

---

## Deployment & Production Readiness (Render + Vercel)

For the complete step-by-step production deployment guide, architecture diagrams, and smoke-test procedures, see [DEPLOYMENT.md](file:///c:/Users/Arnav/Desktop/projects/rag-project/DEPLOYMENT.md).

### Quick Deployment Summary

- **Render Blueprint**: Deploy via one-click `render.yaml` Infrastructure-as-Code Blueprint or manual web service.
- **Python Version**: Pinned to `3.11.10` via `.python-version` and `PYTHON_VERSION=3.11.10` for FastEmbed ONNX CPU wheel compatibility.
- **Persistent Vector Store**: `VECTOR_STORE_BACKEND=pinecone` with `PINECONE_API_KEY` and `PINECONE_INDEX_NAME=scholytics-papers` (dimension `384`, metric `cosine`).
- **Zero Secret Leaks**: All credentials remain strictly on Render backend. Zero secrets in `NEXT_PUBLIC_*` or frontend code.
- **CORS Configuration**: `FRONTEND_ORIGIN` configured on Render with Vercel deployment URL (supports comma-separated origins).
- **Frontend (Vercel)**: Next.js 14 deployed with root directory `frontend` and `NEXT_PUBLIC_API_URL=https://your-backend.onrender.com`.

### Pre-Deployment Validation
Run the automated configuration validator before deploying:
```bash
python backend/scripts/validate_config.py --env production
```

### Health & Observability Endpoints
- **Liveness Check**: `GET /health/live` — Returns `{"status": "alive", "uptime_seconds": ..., "version": "1.0.0"}` immediately without dependency calls.
- **Readiness Check**: `GET /health/ready` — Inspects vector store initialization, active backend (`chroma` or `pinecone`), embedder status, and Groq API key presence without external network probes.
- **Telemetry & Metrics**: `GET /api/metrics` — Returns in-memory operational counters and rolling p50/p95 latency metrics.
- **Cache Diagnostics**: `GET /api/cache/stats` — Reports LRU cache hit/miss rates and eviction stats.
