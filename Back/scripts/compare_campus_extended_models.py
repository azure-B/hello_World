"""Benchmark additional travel-time regressors with the original survey protocol."""
import argparse
import sys
from pathlib import Path

import numpy as np
from sklearn.ensemble import ExtraTreesRegressor, GradientBoostingRegressor
from sklearn.linear_model import HuberRegressor, QuantileRegressor

from campus_movement import OUTPUT, write_csv
from compare_campus_models import FOLDS, SEED, estimators, evaluate, export_results, load_survey

RESAMPLES = 5000


def all_estimators():
    return {
        **estimators(),
        "huber": HuberRegressor(fit_intercept=False, max_iter=500),
        "median_quantile": QuantileRegressor(quantile=0.5, alpha=0, fit_intercept=False),
        "extra_trees": ExtraTreesRegressor(n_estimators=200, random_state=SEED),
        "gradient_boosting_absolute": GradientBoostingRegressor(loss="absolute_error", random_state=SEED),
        "gradient_boosting_squared": GradientBoostingRegressor(loss="squared_error", random_state=SEED),
    }


def paired_differences(participants, actual, predictions):
    unique, group_idx = np.unique(participants, return_inverse=True)
    group_sizes = np.bincount(group_idx)
    samples = np.random.default_rng(SEED).integers(len(unique), size=(RESAMPLES, len(unique)))
    sample_size = group_sizes[samples].sum(axis=1)

    def losses_by_sample(error):
        absolute = np.bincount(group_idx, weights=np.abs(error))
        squared = np.bincount(group_idx, weights=error**2)
        return {
            "mae": absolute[samples].sum(axis=1) / sample_size,
            "rmse": np.sqrt(squared[samples].sum(axis=1) / sample_size),
        }

    rows = []
    for baseline in ("route_median", "bayesian_linear"):
        ref_error = predictions[baseline] - actual
        ref_losses = losses_by_sample(ref_error)
        for candidate, prediction in predictions.items():
            if candidate == baseline:
                continue
            error = prediction - actual
            losses = losses_by_sample(error)
            deltas = {
                "mae": np.abs(error).mean() - np.abs(ref_error).mean(),
                "rmse": np.sqrt((error**2).mean()) - np.sqrt((ref_error**2).mean()),
            }
            for metric, delta in deltas.items():
                low, high = np.quantile((losses[metric] - ref_losses[metric]) * 60, [0.025, 0.975])
                rows.append((candidate, baseline, metric, float(delta * 60), float(low), float(high)))
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("survey", type=Path)
    parser.add_argument("--output", type=Path, default=OUTPUT / "extended-models")
    args = parser.parse_args()
    groups, routes, actual = load_survey(args.survey)
    predictions = evaluate(groups, routes, actual, all_estimators)
    metrics = export_results(args.output, actual, routes, predictions)
    differences = paired_differences(groups, actual, predictions)
    write_csv(
        args.output / "paired-differences.csv",
        ("model", "reference", "metric", "difference_sec", "bootstrap_2.5pct_sec", "bootstrap_97.5pct_sec"),
        ((*row[:3], *(f"{x:.4f}" for x in row[3:])) for row in differences),
    )
    print(f"{len(set(groups))} participants / {len(actual)} observed times / {FOLDS} grouped folds")
    for model, _, mae, rmse in metrics:
        print(f"{model:27} MAE {mae:.4f} min  RMSE {rmse:.4f} min")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
