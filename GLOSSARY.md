# SOVA-WAF glossary

| Term | Meaning in this project |
|---|---|
| Request | One HTTP operation. A browser tab can generate many requests with different verdicts. |
| Verdict | Allow, Flag, Challenge or Block assigned to a single request. |
| Hard rule | A qualifying signature match that determines Block before the learned detectors run. |
| Session snapshot | Behavioural features available at inspection time. Missing history and an observed quiet session both currently produce a zero offline score. |
| Fusion weight | A coefficient combining detector signals. A zero coefficient gives that signal no influence on the fused score. |
| Authentication control | A labelled benign fixture exercising a login, bearer token, refresh or OAuth flow. |
| Account takeover | The external login dataset's incident label. It describes an account event and cannot directly label an unrelated HTTP request. |
| False positive | A benign request counted as detected under the experiment's stated decision threshold. |
