import csv, hashlib, json
from pathlib import Path
import torch
from app.training.pipeline import FeaturePipeline, record_to_parsed, run_rules, get_settings, record_behavioral_score
from app.detection.anomaly.detector import load_bundle
from app.enforcement.decision_engine import decide, load_fusion
torch.set_num_threads(1)
base = Path("data/registry")
model = base / json.loads((base/"current.json").read_text())["current"]
holdout = Path("data/evaluation/frozen_holdout.jsonl")
reference = json.loads((model/"evaluation.json").read_text())
assert hashlib.sha256(holdout.read_bytes()).hexdigest() == reference["holdout_sha256"]
bundle, fusion, pipeline = load_bundle(model), load_fusion(model), FeaturePipeline()
assert bundle.transformer is not None and bundle.iforest is not None
with open("research_figures/holdout_scores.csv","w",newline="") as out:
    writer = csv.writer(out)
    writer.writerow(["row","actual","family","action","fusion","forest","transformer"])
    for index,line in enumerate(holdout.read_text().splitlines(),1):
        row = json.loads(line)
        req = record_to_parsed(row)
        _,rule,hard = run_rules(req)
        s = bundle.scores(req,pipeline.transform(req),get_settings().model.top_k_loss)
        forest, tf = s["iforest_raw"], s["transformer_raw"]
        d = decide(*bundle.calibrated(rule,forest,tf),record_behavioral_score(row),hard,fusion)
        writer.writerow([index,row["label"],row["family"],d.action,1 if hard else d.fused,forest,tf])
