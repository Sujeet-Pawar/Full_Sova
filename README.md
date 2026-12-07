# SOVA-WAF

Smart Adaptive Firewall: hybrid rules + Isolation Forest + Transformer, reverse proxy, and a browser extension that inspects real internet traffic.

The generated regression corpus covers JWTs, cookies, OAuth and media URLs, including `https://www.youtube.com/watch?v=6C-xmYnZ_Rc`. This is a research prototype; results on that corpus do not guarantee safe handling of all internet traffic.

Public dataset sources: [DATASETS.md](DATASETS.md). Architecture plan: [plan.md](plan.md).

## Quick start

```powershell
cd E:\major_project_Sova
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env

# Generate JWT-safe corpus + train (FAST mode is default)
python scripts/run_notebooks.py

# Build the dashboard before serving it from FastAPI
npm --prefix frontend install
npm --prefix frontend run build

# API + dashboard
python -m uvicorn app.main:app --host 127.0.0.1 --port 8443 --reload
```

Dashboard: http://127.0.0.1:8443  (default login `admin` / `sova-admin`)

Frontend (dev):

```powershell
cd frontend
npm install
npm run dev
```

Build the dashboard served by FastAPI with `npm run build` in `frontend/`.
The existing `frontend/dist/` bundle predates the latest source edits and needs rebuilding.

Load `extension/` in Chrome as an unpacked extension. Point it at `http://127.0.0.1:8443`.

## Tests

```powershell
pytest -q
```

## Review and verification (30 November 2026)

See [REVIEW.md](REVIEW.md) for fixed defects, measurements and remaining plan work.
The local `.venv` is incomplete. During this review, backend tests and FAST training
ran using the installed system `python`; dependency installation failed because DNS
was unavailable. Install `requirements.txt` into your chosen environment before running.

Training through `/api/models/train` or `/api/models/retrain` writes a candidate under
`data/registry/candidate/`. It does not change the live engine. Promotion requires a
complete bundle, every hard negative to Allow, and AUC drops no greater than 0.04
(Isolation Forest) and 0.03 (fused) on the same frozen holdout. `/api/models/rollback`
switches to the previous version. `python scripts/run_notebooks.py` runs all five
stages, including evaluation and initial promotion.

Set `SOVA_CPU_THREADS=2` for bounded CPU inference; `.env` values override YAML defaults.
Public origin registration requires successful DNS resolution. The proxy validates all
resolved addresses and connects to a checked address while retaining Host and TLS SNI.
Bodies over 1 MB are rejected by the proxy.

The browser extension covers ordinary page fetch, asynchronous XHR, form submissions,
and observes navigation. It fails open when the engine is unavailable (OFF badge).
Page JavaScript can interfere with MAIN-world hooks and the message bridge. Navigation
observation is asynchronous and does not guarantee blocking before a request reaches
its destination. Workers, service workers and other browser network paths are not fully
covered. Use the reverse proxy for enforced inspection of registered origins.
