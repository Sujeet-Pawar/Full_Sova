"""Notebook 01 equivalent: generate corpus and splits."""
from app.training.pipeline import prepare_corpus

if __name__ == "__main__":
    print(prepare_corpus()["split"]["holdout_family"])
