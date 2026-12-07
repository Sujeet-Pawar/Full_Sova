# Working on SOVA-WAF

Use the following project workflows when the corresponding skills are installed.

- **research**: Record the primary source, label definition, split unit and limitations for each dataset in DATASETS.md. Keep authentication events, JWT compatibility fixtures and labelled HTTP requests distinct when reporting metrics.
- **domain-modeling**: Use the vocabulary in GLOSSARY.md throughout the gateway, dashboard and research notebooks. Check new terms against actual stored fields before adding them.
- **tdd**: For a behaviour change, reproduce one observable failure at the relevant public boundary, implement the smallest correction, then refactor with the regression check passing. Use local fixtures for browser and inspection cases.
- **improve-codebase-architecture**: Trace callers before moving logic. Keep one inspection engine for the proxy and inspection API, and use the same scoring and preprocessing routines in training and evaluation.
- **ponytail**: Prefer the smallest change that satisfies the observed requirement. Reuse existing modules and avoid maintaining separate copies of detector logic in notebooks.
- **ponytail-review**: Review the resulting diff for unnecessary branches, duplicated logic and changes unrelated to the request. Preserve decision explanations and the distinction between a request block and a tab redirect.
