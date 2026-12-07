"""Compare lecture model families on the four travel-time routes measured by the survey."""
import argparse
import csv
import sys
from pathlib import Path

import numpy as np
from openpyxl import load_workbook
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import BayesianRidge, LinearRegression
from sklearn.model_selection import GroupKFold
from sklearn.neighbors import KNeighborsRegressor
from sklearn.svm import SVR
from sklearn.tree import DecisionTreeRegressor

from campus_movement import OUTPUT

ROUTES = ("본부동→백석홀 (분)", "목양관 1→5층 (분)", "진리관 1→5층 (분)", "본부동 1→5층 (분)")
FOLDS = 6
SEED = 42


def load_survey(path):
    workbook = load_workbook(path, read_only=True, data_only=True)
    try:
        rows = iter(workbook["응답 데이터"].values)
        next(rows)
        next(rows)
        header = next(rows)
        columns = [header.index(route) for route in ROUTES]
        participants = []
        route_ids = []
        minutes = []
        for row in rows:
            if row[0] is None:
                continue
            for route, col in enumerate(columns):
                number = row[col]
                if number is None:
                    continue
                if not isinstance(number, (float, int)) or not np.isfinite(number) or number <= 0:
                    raise ValueError(f"Invalid time in {ROUTES[route]}")
                participants.append(row[0])
                route_ids.append(route)
                minutes.append(number)
        return np.asarray(participants), np.asarray(route_ids), np.asarray(minutes)
    finally:
        workbook.close()


def estimators():
    return {
        "linear_regression": LinearRegression(fit_intercept=False),
        "bayesian_linear": BayesianRidge(fit_intercept=False),
        "knn_regression": KNeighborsRegressor(n_neighbors=12),
        "decision_tree": DecisionTreeRegressor(random_state=SEED),
        "random_forest": RandomForestRegressor(n_estimators=200, random_state=SEED),
        "svr_rbf": SVR(kernel="rbf", C=1.0, epsilon=0.1),
    }


def evaluate(groups, route_ids, actual, build_estimators=estimators):
    features = np.eye(len(ROUTES))[route_ids]
    predictions = {name: np.full(len(actual), np.nan) for name in ("route_median", *build_estimators())}
    for train, test in GroupKFold(n_splits=FOLDS).split(features, actual, groups):
        if set(groups[train]) & set(groups[test]):
            raise ValueError("Participants overlap between training and testing")
        medians = [np.median(actual[train][route_ids[train] == route]) for route in range(len(ROUTES))]
        predictions["route_median"][test] = np.asarray(medians)[route_ids[test]]
        for name, model in build_estimators().items():
            model.fit(features[train], actual[train])
            predictions[name][test] = model.predict(features[test])
    if any(not np.isfinite(pred).all() for pred in predictions.values()):
        raise ValueError("Not all observations have finite out-of-fold predictions")
    return predictions


def export_results(output, actual, route_ids, predictions):
    output.mkdir(parents=True, exist_ok=True)
    by_model = []
    by_route = []
    for model, predicted in predictions.items():
        error = predicted - actual
        by_model.append((model, len(actual), np.abs(error).mean(), np.sqrt((error ** 2).mean())))
        for route, label in enumerate(ROUTES):
            subset = route_ids == route
            residuals = error[subset]
            by_route.append((model, label, int(subset.sum()), predicted[subset].mean(),
                             np.abs(residuals).mean(), np.sqrt((residuals ** 2).mean())))
    by_model.sort(key=lambda row: row[2])
    with (output / "model-comparison.csv").open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(("model", "test_observations", "mae_min", "rmse_min"))
        writer.writerows((model, n, f"{mae:.4f}", f"{rmse:.4f}") for model, n, mae, rmse in by_model)
    with (output / "model-comparison-by-route.csv").open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(("model", "route", "test_observations", "mean_oof_prediction_min", "mae_min", "rmse_min"))
        writer.writerows((model, route, n, f"{mean:.4f}", f"{mae:.4f}", f"{rmse:.4f}")
                         for model, route, n, mean, mae, rmse in by_route)
    return by_model


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("survey", type=Path)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()
    groups, routes, actual = load_survey(args.survey)
    predictions = evaluate(groups, routes, actual)
    metrics = export_results(args.output, actual, routes, predictions)
    print(f"{len(set(groups))} participants / {len(actual)} observed times / {FOLDS} grouped folds")
    for model, _, mae, rmse in metrics:
        print(f"{model:18} MAE {mae:.4f} min  RMSE {rmse:.4f} min")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
