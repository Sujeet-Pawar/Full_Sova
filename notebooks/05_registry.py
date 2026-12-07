"""Notebook 05: promote current models into the versioned registry."""
from app.config import get_settings
from app.feedback.registry import ModelRegistry
from app.training.pipeline import evaluate_models

if __name__ == "__main__":
    cfg = get_settings()
    print("evaluation", evaluate_models(cfg.paths.resolve("models_dir")))
    dest = ModelRegistry().promote(cfg.paths.resolve("models_dir"))
    print("promoted", dest)
