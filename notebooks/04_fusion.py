"""Notebook 04: percentile calibration and logistic fusion."""
from app.training.pipeline import calibrate_and_fuse, grouped, prepare_corpus

if __name__ == "__main__":
    prepared = prepare_corpus()
    splits = grouped(prepared["all"], prepared["split"])
    print(calibrate_and_fuse(splits))
