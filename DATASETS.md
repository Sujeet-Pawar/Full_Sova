# Public HTTP / WAF datasets (free)

These are the main **online, free** corpora used in academic WAF and web-attack papers. Use them as a **parallel real-data track** (`data/raw_real/`). Do **not** overwrite judged artefacts in `data/models/`.

None of the classic corpora include modern `Authorization: Bearer` JWTs or YouTube-style media URLs. SOVA-WAF therefore **generates** a JWT/OAuth/media benign track and can optionally merge the public sets below.

## Full HTTP requests (headers + body)

| Dataset | What it is | Why use it | License / access | URL |
|---|---|---|---|---|
| **CSIC 2010 HTTP** | Spanish e-commerce (`tienda1`): 36k normal train, 36k normal test, ~25k anomalous | Standard WAF benchmark (SQLi, XSS, traversal, etc.) | Free for research | Original page (often down): https://www.isi.csic.es/dataset/ — **GitHub mirror:** https://github.com/msudol/Web-Application-Attack-Datasets/tree/master/OriginalDataSets/csic_2010 — also https://gitlab.fing.edu.uy/gsi/web-application-attacks-datasets |
| **ECML/PKDD 2007** | Full HTTP requests from the ECML/PKDD discovery challenge | Older but complete request lines + bodies | Free | Same collection: https://github.com/msudol/Web-Application-Attack-Datasets |
| **HTTP CSIC 2010 (CSV mirrors)** | Converted CSIC dumps used in Kaggle / notebooks | Easier pandas ingest | Free | Search Kaggle “CSIC 2010”; GitHub: https://github.com/Kiinitix/HTTP-CSIC-2010 |

Prepare CSIC with the downloader. It downloads the mirror archive, extracts only the three original HTTP request files, verifies each SHA-256 digest, and writes `data/raw_real/csic_2010/csic_2010_manifest.json`:

```bash
python scripts/fetch_public_datasets.py
```

The unified research notebook requires these prepared CSIC files for its external evaluation. If the network is unavailable, copy the three files and their manifest from a trusted source into `data/raw_real/csic_2010/`; the notebook checks every digest before use. The generated SOVA corpus remains a separate experiment.

## Parameter / payload datasets (query or body values only)

| Dataset | What it is | URL |
|---|---|---|
| **HttpParamsDataset** | ~31k HTTP parameter values: benign, SQLi, XSS, CMDi, path traversal | https://github.com/Morzeux/HttpParamsDataset |
| **FWAF / ML-based WAF sample sets** | Labeled URLs used in several “ML WAF” tutorials (high duplication; use carefully) | Common mirrors on GitHub, e.g. search `fwaf dataset github` |
| **CSIC-derived payload extracts** | Just the `precio=`, `login=` values from CSIC | Often bundled with HttpParams |

## Payload lists (attacks only — mix into the generator, not a full traffic model)

| Source | What it is | URL |
|---|---|---|
| **PayloadsAllTheThings** | Community SQLi, XSS, SSRF, SSTI, XXE, CRLF payloads | https://github.com/swisskyrepo/PayloadsAllTheThings |
| **FuzzDB** | Attack strings and discovery lists | https://github.com/fuzzdb-project/fuzzdb |
| **SecLists (Fuzzing / Web-Content)** | Wordlists including XSS/SQLi snippets | https://github.com/danielmiessler/SecLists |
| **OWASP ModSecurity CRS** | Regression tests / example attacks for a signature WAF | https://github.com/coreruleset/coreruleset |
| **Payload Box** | XSS, SQLi, SSTI, SSRF payload collections | https://github.com/payloadbox |

## Broader network IDS sets (not HTTP-complete — optional extra)

These are **packet or flow** datasets. They are useful for literature comparison but are **not** a substitute for HTTP request inspection.

| Dataset | URL |
|---|---|
| CIC-IDS2017 / CSE-CIC-IDS2018 | https://www.unb.ca/cic/datasets/ |
| NSL-KDD | https://www.unb.ca/cic/datasets/nsl.html |
| UNSW-NB15 | https://research.unsw.edu.au/projects/unsw-nb15-dataset |

## What this project uses by default

1. **Primary:** `traffic_generator` JWT-safe internet corpus (benign YouTube, OAuth, Bearer tokens, cookies + 9 attack families).
2. **External benchmark:** CSIC 2010 normal traffic is added to anomaly-model training, and its separate normal/attack test sample is used for transfer evaluation. The notebook reports these results separately from the synthetic SOVA holdout.

## Authentication data for the research notebooks

| Source | Suitable evaluation | Scope and handling |
|---|---|---|
| [Login Data Set for Risk-Based Authentication](https://zenodo.org/records/6782156) and [author documentation](https://github.com/das-group/rba-dataset) | Chronological login risk with repeated pseudonymous accounts and an incident-response account takeover label | Synthesized from one SSO provider. It contains no HTTP request body or JWT field. Extract the CSV to `data/raw_real/rba-dataset.csv` for `paper_behaviour_rba.ipynb`. Use prior outcomes only, report the positive count, and compare average precision with takeover prevalence. |
| [RFC 7519 example tokens](https://www.rfc-editor.org/rfc/rfc7519#section-3.1) and [JOSE Cookbook JSON examples](https://github.com/ietf-jose/cookbook) | Public, reproducible token parsing and redaction fixtures | These examples document token formats. They provide no estimate of real login frequency or WAF accuracy. A valid token format alone does not establish that a request is benign. |
| SOVA synthetic authentication controls | JWT bearer requests, OAuth and encoded inputs under controlled request labels | Keep these results separate from externally measured login risk. Count distinct templates and report false alarms by template. |

For a combined evaluation, collect consented or controlled HTTP records with independent request labels and pseudonymous session history. Derive the pre-request rate and prior failures before each verdict. Keep related sessions together, hold out later sessions, fit with and without behaviour on the same data, and compare recall at a fixed false-positive budget. Do not join unrelated users or sessions across these datasets. Publish token-presence and token-shape summaries without credential values.

### Reproducing the combined HTTP experiment

The unified notebook groups generated requests by template and reserves the configured attack family for holdout. For CSIC it uses the original file labels (normal or anomalous) and deduplicates by method, original URL and body. It removes keys appearing under conflicting labels and excludes every normal-training key from the external normal test pool. Header-only differences collapse under this definition.

With the default fast configuration and seed 42, the Isolation Forest fits on 3,072 generated and 2,000 CSIC normal requests. The unified notebook fine-tunes the Transformer from data/models on all 5,072 benign requests with one tenth of the configured learning rate. Fast-mode training from scratch samples up to 400 benign requests. Calibration and fusion use generated validation requests. The external test samples 200 normal and 200 anomalous requests from the CSIC test files. Its balanced class ratio and single legacy application limit how these metrics transfer to live traffic. The command-line training stages use the generated corpus alone.
