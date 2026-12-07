# SOVA-WAF — complete end-to-end plan

This is the source of truth for building the project by tomorrow. It follows the project report, with two locked changes from you:

1. **New dataset** so JWT, cookies, OAuth, and real sites (YouTube) are not classified as attacks.
2. **Whole-internet use** via reverse proxy + browser extension. **No demo sites.**

Public dataset URLs: [DATASETS.md](DATASETS.md).

---

## 1. Problem this system must solve

A Web Application Firewall sits in front of HTTP/HTTPS traffic and decides **Allow / Flag / Challenge / Block**.

The previous system failed on genuine internet traffic because:

| Failure | Why it happened | Fix in this build |
|---|---|---|
| YouTube `https://www.youtube.com/watch?v=6C-xmYnZ_Rc` blocked | Benign media URLs never appeared in training; long query strings looked “anomalous” | Benign media templates + media fast-path in the extension + `query_looks_like_video_id` feature |
| JWT / `Authorization: Bearer` blocked | Headers were either scanned as SQLi/XSS or fed raw to ML; JWT entropy looked like an attack | Never regex-scan `Authorization`/`Cookie`; replace JWT with `<JWT>` before ML |
| Double-encoded searches (`AT%2526T`) blocked | `malformed.discrepancy` was a **hard hit (≥ 0.85)** | Cap that rule **below 0.85** so it cannot short-circuit to Block |
| Training data “bad” | Synthetic e-commerce only; CSIC 2010 never downloaded; no JWT/OAuth | New generator + optional public corpora in an isolated folder |

Success for tomorrow: a real YouTube watch URL **plays**, a JWT API GET **Allows**, and `' OR '1'='1` **Blocks** with a Why? explanation.

---

## 2. What we will ship (scope)

### In

- One inspection engine used by every capture path.
- **Mode A — reverse proxy** on `:8443` for any **registered public origin** (`/p/{site_id}/...`).
- **Mode C — Chrome MV3 extension** that inspects real browsing (navigation, fetch, XHR, forms) across the internet.
- **Mode D (cheap) — `POST /api/inspect`** so the extension and Request Tester share the same API.
- Dashboard (React): login, live events, Security Events, Request Tester (YouTube + JWT presets), Sites, Alerts, Model Training.
- Hybrid detection: 9 rule families + Isolation Forest + Transformer + session behaviour.
- Percentile calibration + logistic fusion + four decision bands.
- Explainability on every non-Allow decision.
- Shadow-gated retraining (promote / rollback).
- New JWT-safe corpus, training scripts, pytest.

### Out

- Demo shop / blog / API (ports 8090–8092).
- mitmproxy / system forward proxy (only if time remains after the items above).
- Cloud WAF, GPU requirement, Docker-only deploy.

### Hardware / software (from the report)

- Python 3.10+, CPU PyTorch, scikit-learn, FastAPI, SQLite, React + Vite.
- Laptop CPU, 8 GB RAM recommended for training.
- `SOVA_FAST_MODE=true` while iterating; one full train overnight if time allows.

---

## 3. Runtime architecture

```text
  Browser (any site)                    Client / curl
         |                                    |
         | fetch/XHR/nav                      | /p/{site_id}/...
         v                                    v
  MV3 extension ---- POST /api/inspect ----> FastAPI :8443
  (media fast-path)                          |
                                             +-- inspect_engine (ONE)
                                             |     parse → normalize → sanitize
                                             |     redact JWT/auth
                                             |     rules ∥ Transformer ∥ IsolationForest ∥ behaviour
                                             |     calibrate → fuse → Allow/Flag/Challenge/Block
                                             +-- reverse proxy forward (Allow/Flag only)
                                             +-- SQLite hot log + WebSocket
                                             +-- React dashboard
                                             v
                                        Real origin (internet)
```

**Invariant:** proxy, extension, and Request Tester all call `app/gateway/inspect_engine.py`. No second rule set.

**Fail-closed default:** if the engine errors, Block (per-site override later). Secrets are masked before any log write.

---

## 4. Request path (ten steps)

1. **Capture** — extension or reverse proxy or `/api/inspect`.
2. **Parse** — method, URL, path, query, headers, body.
3. **Normalize** — recursive percent-decode (cap rounds), NFKC, `\` → `/`, hex/unicode unescape. Over-decode stops when the string stops changing.
4. **Sanitize** — strip nulls/control chars; max body 1 MB inspected.
5. **Redact for ML** — `Authorization`, `Cookie`, `Set-Cookie`, `X-Api-Key`, `X-CSRF-Token` are **not** tokenized. JWT-shaped strings (`eyJ… . … . …`) become `<JWT>`.
6. **Tokenize** — byte ids, max 512, mask token 255. Input = `METHOD path?query\nbody` after redaction. **Headers stay out of the Transformer** (report finding: headers collapsed AUC).
7. **Detect in parallel**
   - Rules on raw + normalized **URL/query/body** and on header *names* plus non-credential header *values*. Skip `authorization` and `cookie` values. Ignore `Origin`/`Referer` for SSRF.
   - Transformer: mean of top-10 per-token reconstruction losses.
   - Isolation Forest: 101-d vector including `has_jwt`, `has_bearer`, `query_looks_like_video_id`.
   - Behaviour: session rates / 404s / method diversity (fusion weight **0** until more labels).
8. **Calibrate** — each raw score → benign-validation percentile; tail headroom 2%.
9. **Fuse** — `0.489*rule + 0.380*IF + 0.131*TF + 0.0*beh` then refit with logistic regression on val.
10. **Decide & enforce**
    - Hard rule ≥ 0.85 → **Block** immediately (no ML).
    - Else fused score: Allow `< 0.7053` / Flag `< 0.8333` / Challenge `< 0.8593` / Block `≥ 0.8593` (refit on val).
    - Allow/Flag: forward (proxy) or let the browser continue (extension).
    - Challenge: JS proof-of-work + HMAC cookie.
    - Block: branded 403 HTML or JSON.
    - Log + WebSocket + Why? panel.

### Media fast-path (extension only)

Do **not** POST video bodies or `Range` requests to the engine (YouTube playback would stall).

Fast-path Allow (URL inspect only, or skip):

- Hosts: `googlevideo.com`, `ytimg.com`, `ggpht.com`, `youtube.com` playback/media paths (`/videoplayback`, `/generate_204`).
- Headers: `Range:` present and method GET.
- Dest: `media` / `video` / `audio` if the extension can see it.

Still **full inspect**: HTML documents, XHR/fetch with JSON/form bodies, `/watch` navigation (query `v=6C-xmYnZ_Rc` must Allow).

---

## 5. Dataset plan (new corpus)

### 5.1 Why not CSIC alone

CSIC 2010 is a 2010 e-commerce dump. It has **no JWTs, no OAuth, no YouTube**. Training only on it will re-learn the old false positives.

### 5.2 Primary corpus (we generate)

| Split role | Target (full) | FAST mode |
|---|---|---|
| Benign | ≥ 60,000 | 4,000 |
| Attack | ≥ 18,000 | 2,000 |
| Mutation | 30% of attacks | 30% |
| Holdout family | mutated CRLF | same |

**Benign templates** (must exist): `youtube_watch` (includes **exact** `v=6C-xmYnZ_Rc`), `youtube_embed`, `googlevideo_media`, `github_nav`, `wikipedia`, `search_query`, `double_encoded_search` (`AT%2526T`), `jwt_api_get`, `jwt_refresh` (JWT in JSON body), `oauth_callback`, `cors_preflight`, `rest_json`, `graphql_benign`, `file_metadata`, `pagination`, `login_form`, `cdn_static`.

**Attack families:** SQLi, XSS, command injection, path traversal, SSRF, XXE, SSTI, CRLF, malformed. Payloads in query/body only.

**Mutations:** URL encode, double encode, case, comments, hex, whitespace, unicode, null, fragment.

**Hard-negative file** `data/raw/hard_negatives.jsonl` — must all Allow in eval:

- Exact YouTube URL (your sample).
- ≥ 200 JWT Bearer GETs.
- ≥ 200 double-encoded legitimate searches.

**Splits:** template-stratified (a template never appears in two splits). Holdout = `crlf_mutated` plus JWT-benign rows that must not Block.

### 5.3 Public free datasets (optional, isolated)

Download into `data/raw_real/` only. Never overwrite `data/models/`.

| Dataset | Free URL |
|---|---|
| CSIC 2010 HTTP (mirror) | https://github.com/msudol/Web-Application-Attack-Datasets/tree/master/OriginalDataSets/csic_2010 |
| Same collection (GitLab) | https://gitlab.fing.edu.uy/gsi/web-application-attacks-datasets |
| HttpParams (SQLi/XSS/CMDi/path values) | https://github.com/Morzeux/HttpParamsDataset |
| PayloadsAllTheThings | https://github.com/swisskyrepo/PayloadsAllTheThings |
| FuzzDB | https://github.com/fuzzdb-project/fuzzdb |
| SecLists | https://github.com/danielmiessler/SecLists |
| ModSecurity CRS tests | https://github.com/coreruleset/coreruleset |
| CIC / NSL-KDD (network, not HTTP-complete) | https://www.unb.ca/cic/datasets/ |

Script: `scripts/fetch_public_datasets.py` (GitHub first; skip cleanly if offline).

---

## 6. Detection design

### 6.1 Rule engine (9 families)

| Family | Typical score | Hard hit (≥ 0.85)? |
|---|---|---|
| SQLi | 0.55–0.95 | yes except comment/DML |
| XSS | 0.75–0.95 | yes except weak DOM |
| Command injection | 0.45–0.95 | chain/shell only |
| Path traversal | 0.85–0.95 | yes |
| SSRF / XXE / SSTI | 0.85–0.95 | yes |
| CRLF | 0.55–0.95 | encoded header/split only; **not** raw CR/LF in bodies |
| Malformed | 0.60–0.80 | **discrepancy is NOT a hard hit** |

Surfaces: raw URL+query+body, normalized URL+query+body, non-credential headers (raw + normalized). Deduplicate by rule id; +0.05 if two families fire.

### 6.2 Transformer

- 4 layers, dim 128, 8 heads, FF 512, byte vocab 256, max 512 tokens.
- Train **benign only**, masked LM 15%, AdamW 1e-4.
- Score = mean of top-10 token NLL. Those tokens feed Why?.

### 6.3 Isolation Forest

- 300 trees, `max_samples=min(1024,n)`, contamination 0.01, seed 42.
- Input: 101-d = 5×8 views + 61 raw (lexical, statistical, contextual, behavioural snapshot, flags).
- Extra flags: `has_jwt`, `has_bearer`, `query_looks_like_video_id`.

### 6.4 Behaviour

- Session key = SHA-256 prefix of cookie+IP+UA; 1 h idle; cap 10k sessions.
- Heuristic thresholds from the report (rate, failures, 404s).
- Neural 101→256→128→64→5 **display only**, fusion weight 0.

### 6.5 Fusion defaults (until notebook 04 refits)

Weights: rule 0.489, IF 0.380, TF 0.131, beh 0.000.  
Bands: Allow 0.7053 / Flag 0.8333 / Challenge 0.8593.

---

## 7. Repository layout (what to implement)

```text
plan.md
DATASETS.md
README.md
requirements.txt
.env.example
config/config.yaml
app/
  config.py
  main.py                          # FastAPI app
  request_processing/
    parser.py, normalizer.py, sanitizer.py, tokenizer.py
  feature_engine/pipeline.py
  detection/rules/                 # sqli, xss, cmdi, traversal, ssrf_xxe_ssti, header_injection, malformed, engine
  detection/anomaly/               # transformer_model, isolation_forest, calibration, detector
  detection/behavioral/            # session_tracker, detector
  enforcement/                     # decision_engine, challenge, block pages
  gateway/inspect_engine.py
  gateway/proxy.py
  gateway/api_routes.py
  gateway/websocket_manager.py
  storage/hot.py, cold.py, registry.py
  logging_service/masking.py
  feedback/harvest.py
  training/pipeline.py
traffic_generator/generator.py
notebooks/01_data.py … 05_registry.py
scripts/run_notebooks.py
scripts/fetch_public_datasets.py
frontend/                          # Vite React
extension/                         # MV3
tests/
data/raw/  data/raw_real/  data/models/  data/registry/
```

---

## 8. API and security

| Surface | Role |
|---|---|
| `POST /api/auth/login` | JWT for dashboard |
| `GET /api/events` | paged security events |
| `WS /ws/events?token=` | live feed |
| `POST /api/inspect` | extension + tester; `X-API-Key` |
| `POST /api/tester` | same inspect, always logged |
| `CRUD /api/sites` | register **public** upstreams only (block RFC1918/loopback unless `SOVA_ALLOW_PRIVATE_ORIGINS`) |
| `GET/POST /p/{site_id}/{path}` | reverse proxy |
| `{site_id}.localhost:8443` | optional vhost proxy |
| `POST /api/feedback` | TP / FP / benign |
| `POST /api/models/retrain` | Isolation Forest fast loop |
| `POST /api/models/promote` / `rollback` | registry |

Env: `SOVA_SECRET_KEY`, `SOVA_FAST_MODE`, `SOVA_INSPECT_CONTROL_PLANE`, `SOVA_ALLOW_PRIVATE_ORIGINS`, `SOVA_ADMIN_USER`, `SOVA_ADMIN_PASSWORD`, `SOVA_API_KEY`.

Mask before log: authorization, cookie, set-cookie, password, token, secret, card, otp, api_key.

Default admin: `admin` / `sova-admin` (change in `.env`).

---

## 9. Reverse proxy (Mode A)

- Register site: `{ id, upstream: "https://httpbin.org", fail_closed: true }`.
- Client hits `http://127.0.0.1:8443/p/httpbin/get`.
- Engine inspects reconstructed request (method, path `/get`, headers, body).
- Allow/Flag → `httpx` stream to upstream; rewrite `Location` and `Set-Cookie` domain.
- Challenge/Block → local 403 / PoW page, **no** upstream call.
- SSRF guard: refuse private/loopback upstreams unless override.

This protects **chosen real sites**, not every hostname on earth. Whole-internet browsing is the extension.

---

## 10. Browser extension (Mode C)

| File | Job |
|---|---|
| `manifest.json` | MV3, `<all_urls>`, `declarativeNetRequest`, host permission to `127.0.0.1:8443` |
| `page_guard.js` | MAIN world: wrap `fetch`, `XHR`, `HTMLFormElement.submit` |
| `content.js` | isolated world: nonce `postMessage` bridge |
| `background.js` | service worker `POST /api/inspect`; Block → SOVA tab; Allow → original request |
| `dnr.json` | coarse URL firewall (known malware hosts optional; keep tiny) |

Rules:

- Per-page nonce so a page script cannot forge Allow.
- Service worker calls localhost (pages cannot, due to CORS / private-network access).
- Skip `chrome-extension:`, `chrome:`, `about:`, `devtools:`.
- Media fast-path as in §4.
- If engine is down: **fail-open for browsing** (otherwise the whole web dies) but badge “engine offline.” Proxy stays fail-closed.

---

## 11. Dashboard (frontend)

Visual direction: night operations console (ink `#10161c`, panel `#18222c`, amber `#d4a017`, block `#c23b22`, allow `#3d9b7a`). IBM Plex Sans + IBM Plex Mono. Not generic SaaS cards.

Pages: Login, Dashboard (live counts + recent verdicts), Security Events (filter, Why? drawer), Request Tester, Sites, Alerts, Model Training (run notebooks status, promote/rollback).

**Request Tester presets (must exist):**

1. YouTube GET `/watch?v=6C-xmYnZ_Rc` → Allow.
2. `GET /api/v1/me` + `Authorization: Bearer eyJ…` → Allow.
3. `GET /login?username=admin' OR '1'='1` → Block + rule `sqli.or_tautology`.

Why? shows: matched rules + spans, top Transformer tokens, view contributions, four raw scores, fused score, latency.

Serve built `frontend/dist` from FastAPI; `npm run dev` for UI work.

---

## 12. Training pipeline

| Notebook / script | Output |
|---|---|
| 01 data | `data/raw/*.jsonl`, `data/normalized/split_map.json` |
| 02 Isolation Forest | `data/models/iforest.joblib` |
| 03 Transformer | `data/models/transformer.pt` |
| 04 calibrate + fusion | `data/models/calibration.json`, `fusion.json` |
| 05 registry | `data/registry/v<ts>/` + `current.json` |

Command: `python scripts/run_notebooks.py`

Promote gate: Isolation Forest AUC drop ≤ 0.04 and fused AUC drop ≤ 0.03 vs frozen holdout; else reject.

If models are missing at boot, engine still runs **rules-only** so the demo never is dead.

---

## 13. Tests and live verification

### Automated (`pytest`)

- YouTube watch URL → not Block.
- JWT Bearer + refresh body → not Block.
- OAuth callback `code`/`state` → not Block.
- Double-encoded `AT%2526T` → not Block.
- SQLi / XSS / CMDi / traversal / SSRF → Block.
- Double-encoded SQLi still Block after normalize.
- Credential headers not feeding XSS/SQLi regex.
- Masking redacts Authorization in stored events.
- Site register rejects `http://127.0.0.1`.

### Live (after train + uvicorn)

1. Login dashboard, run YouTube + JWT presets.
2. Run SQLi preset, open Why?.
3. Register `https://httpbin.org`, GET `/p/httpbin/get`.
4. Load unpacked `extension/`, open YouTube watch URL — video plays.
5. From a page, submit a form with `<script>alert(1)</script>` — Block page.

---

## 14. Implementation order (do not skip)

1. Config, settings, `.env.example`, `DATASETS.md` (done).
2. Traffic generator + splits + hard negatives.
3. Request processing (parse/normalize/sanitize/redact/tokenize).
4. Nine rule modules + engine.
5. Feature vector, Isolation Forest, Transformer, calibrator, fusion, inspect_engine.
6. SQLite, masking, WebSocket, FastAPI routes, reverse proxy, block/challenge pages.
7. React dashboard + presets.
8. MV3 extension + media fast-path.
9. Notebooks 01–05 + `run_notebooks.py` + `fetch_public_datasets.py`.
10. pytest + FAST train so `data/models/` exists + README how to run.

---

## 15. Acceptance checklist (tomorrow)

Review update (30 November 2026): see [REVIEW.md](REVIEW.md) for measured results,
fixed defects and remaining implementation gaps. The current dashboard source needs
a fresh production build. Proxy behavior has mock-transport coverage; public-origin
forwarding and Chrome/YouTube playback still require live verification.

- [x] `plan.md` and `DATASETS.md` list free public sources.
- [x] New generator includes JWT, YouTube, OAuth, double-encoded search.
- [x] YouTube watch URL Allows; JWT Allows; SQLi Blocks.
- [ ] Reverse proxy fronts a real public origin.
- [ ] Extension inspects internet traffic without killing YouTube playback.
- [x] Dashboard Request Tester + Why? + live events.
- [x] Models trained at least in FAST mode; tests pass.
- [x] No demo-site apps in the repo.

---

## 16. Day timeline

| When | Work |
|---|---|
| First hours | Generator, rules, JWT-safe inspect_engine, tests for YouTube/JWT/SQLi |
| Mid | FastAPI proxy + SQLite + dashboard Request Tester |
| Evening | Extension + media fast-path |
| Overnight | `SOVA_FAST_MODE=false` training if FAST models already work |
| Morning | Live pass: YouTube, JWT, httpbin proxy, SQLi Why? |
