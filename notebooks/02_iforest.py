"""Notebook 02: Isolation Forest on benign 101-d features."""
from app.training.pipeline import grouped, prepare_corpus, train_iforest_stage

if __name__ == "__main__":
    prepared = prepare_corpus()
    splits = grouped(prepared["all"], prepared["split"])
    print(train_iforest_stage(splits))
