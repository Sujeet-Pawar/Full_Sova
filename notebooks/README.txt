SOVA research workflow

1. Install the project requirements, plus matplotlib, ipykernel, and Jupyter.
2. From the project root, run `python scripts/fetch_public_datasets.py csic` once if `data/raw_real/csic_2010/` is missing. The fetcher verifies the three CSIC files and writes a manifest.
3. Open `notebooks/SOVA_WAF_training_and_results.ipynb` and choose Run All. It trains the Isolation Forest and Transformer in notebook code, fits the fusion model, compares the components, and saves model files, figures, and `holdout_metrics.csv` to a timestamped folder under `data/research_runs/`.
4. Use the synthetic SOVA holdout and the external CSIC transfer results as separate experiments. CSIC transfer performance in the current fast sample is weak for the hybrid detector, so do not present the synthetic score as a generalization claim.

The behavioural account takeover study is separate. Its target is login risk, not HTTP request attacks, so it does not contribute to HTTP fusion weights. The current HTTP training rows have no paired session history; the fitted behavioural fusion weight is therefore 0. Set `RUN_RBA=True` in the first notebook cell to run the standalone chronological RBA study. Do not describe that as training the WAF's behavioural component.

The `paper_*` notebooks are optional standalone studies for Isolation Forest, Transformer, fusion, JWT controls, and the separate RBA dataset.
