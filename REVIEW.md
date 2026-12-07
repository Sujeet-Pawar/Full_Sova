# SOVA-WAF code review and implementation status

Reviewed on 30 November 2026 against `plan.md`. This directory has no Git metadata,
so changes were made directly in the supplied workspace.

## Fixed defects

| Severity | Original defect | Implemented correction |
| --- | --- | --- |
| Critical | Application could not import/start: missing exports, invalid CMDi regex, missing database setting | Correct exports and regex, use configured `hot_db` |
| Critical | Parser treated client IP as path; feature extraction expected a nonexistent field | Explicit client IP field, record conversion and compatible call signature |
| Critical | Media filenames/hostname substrings could skip server attack detection | No default server media bypass; hard rules run first, suffix checks use domain boundaries |
| Critical | Proxy trusted unresolved hostnames and `urljoin` could replace the origin | Validate DNS addresses, pin the outgoing IP with Host/TLS SNI, construct paths without origin replacement |
| High | Engine errors, challenge cookie and forwarding behavior were incomplete | Explicit fail-closed responses, PoW/HMAC verification, no upstream calls on Block/unsolved Challenge |
| High | URL secrets, form passwords, rule spans and alerts could leak credentials | Recursive masking before persistence/broadcast; alerts use masked URLs |
| High | Training settings, split function and normalized-text signatures disagreed with callers | Restore compatible typed configuration and pipeline contracts; environment overrides work |
| High | FAST validation took the first rows, potentially excluding attacks | Reproducible random validation sampling |
| High | Live IF features differed from training/calibration features | Keep IF's session and semantic inputs consistent with fitted inputs |
| High | Hard-rule requests still ran ML | Immediate hard-rule verdict and explanation |
| High | Double-encoded CRLF, plus-delimited SQLi and comment-separated SQLi could evade hard rules | Decode relevant surfaces and add regressions |
| High | Retraining overwrote live artifacts; registry lacked architecture, gate and rollback | Separate candidates, complete versioned bundles, frozen-set AUC gate, atomic pointer and rollback |
| Medium | API worker threads discarded WebSocket events | Dispatch to the event loop that owns the connections |
| Medium | Proxy buffered complete responses and mishandled redirects/cookies | Stream raw response bytes, preserve repeated cookies, rewrite same-origin redirects and cookie paths |
| Medium | Static-file fallback allowed path escape | Resolve paths and require containment in the frontend directory |
| Medium | Extension nonce was isolated from MAIN world; only fetch existed | Declarative MAIN-world loading, correlated relay, fetch/XHR/form interception, offline badge and local block page |
| Medium | Stage 05 never promoted; public fetch script was absent | Evaluation/promotion stage and isolated downloader with honest offline status |
| Medium | Dashboard counts were static; rollback/filter controls missing | Live count refresh, verdict filter and rollback control |

## Verification

- 43 backend tests passed, including proxy transport mocks, IP pinning, rewrite behavior,
  deny/no-forward behavior, WebSocket delivery, masking, encoded attacks and rollback.
- FAST run generated 4,000 benign + 2,000 attack requests. Split counts:
  train 4,274; validation 527; test 1,128; attack-family holdout 71.
- Isolation Forest and Transformer artifacts exist. Registry contains evaluated versions.
- 1,211 generated hard negatives all Allow, including the exact YouTube URL and JWTs.
- Frozen evaluation: 400 requests, Isolation Forest AUC **0.452975**, fused AUC
  **0.9067625** after the rule fixes. IF alone is weak on this unseen-template sample.
  Validation AUC 1.0 is not a real-world accuracy claim.
- Frontend/extension JavaScript was syntax parsed with the installed Babel parser;
  production bundling was unavailable because required npm packages were not cached.
- The optional downloader correctly reported DNS failure without writing fake dataset rows.
- External httpbin forwarding and actual Chrome/YouTube playback were not verified.

## Remaining plan work and limitations

1. Install frontend dependencies, rebuild the existing stale `frontend/dist`, then exercise
   login, live events, Why?, candidate training, promotion and rollback in a browser.
2. Verify a real public upstream and load the unpacked extension in Chrome. The extension
   cannot provide tamper-proof, pre-request protection across all browser network paths;
   a page-visible nonce does not fix that trust boundary. Server proxy enforcement is stronger.
3. The behavioral neural classifier, cold Parquet log, feedback-based retraining and a
   separate IF-only retraining loop are not implemented. `/models/retrain` currently runs
   the same candidate pipeline as `/models/train`.
4. Fusion fits nonnegative normalized logistic coefficients; thresholds still use the
   report's default bands. Full threshold refitting and broader real-data evaluation remain.
5. The 101-dimensional feature vector includes padded positions; it is not a full learned
   five-view representation. Transformer inference currently scores unmasked token inputs;
   masked scoring and padding-aware training merit a separate model-quality iteration.
6. Generated mutation coverage is URL/double encoding, case, comments, hex and whitespace;
   the complete planned unicode/null/fragment mutation inventory is not present.
7. Public datasets are optional downloadable archives, not yet parsed/merged into training.
8. Model promotion compares saved evaluation metrics; artifacts and evaluation files must
   remain under trusted local control. This is not a signed artifact supply chain.

No demo-site applications were added. The project remains a research prototype rather
than a completed production WAF. Acceptance items needing live evidence remain unchecked.
