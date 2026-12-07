"""Notebook 03: self-supervised Transformer on benign token sequences."""
from app.training.pipeline import grouped, prepare_corpus, train_transformer_stage

if __name__ == "__main__":
    prepared = prepare_corpus()
    splits = grouped(prepared["all"], prepared["split"])
    train_transformer_stage(splits)
    print("transformer saved")
