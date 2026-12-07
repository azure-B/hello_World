"""Evaluate the lecture models on the all-account campus survey snapshot."""

import argparse
import json
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
from scipy.special import expit
from sklearn.cluster import KMeans
from sklearn.discriminant_analysis import LinearDiscriminantAnalysis
from sklearn.gaussian_process import GaussianProcessRegressor
from sklearn.gaussian_process.kernels import RBF, WhiteKernel
from sklearn.linear_model import BayesianRidge, LinearRegression, Perceptron
from sklearn.metrics import accuracy_score, balanced_accuracy_score, silhouette_score
from sklearn.mixture import GaussianMixture
from sklearn.model_selection import GroupKFold
from sklearn.naive_bayes import GaussianNB
from sklearn.neural_network import MLPClassifier

ROUTES = (
    ('bldg-hq', None, 'bldg-hall', None, '본부동 → 백석홀'),
    ('bldg-mogyang', 1, 'bldg-mogyang', 5, '목양관 1층 → 5층'),
    ('bldg-truth', 1, 'bldg-truth', 5, '진리관 1층 → 5층'),
    ('bldg-hq', 1, 'bldg-hq', 5, '본부동 1층 → 5층'),
)
SEED = 42
FOLDS = 6
SLOW = 5


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def canonical_time(value):
    return datetime.fromisoformat(value).astimezone(timezone.utc)


def movement_key(row):
    return tuple(row[k] for k in ('origin_building_id', 'origin_floor', 'dest_building_id', 'dest_floor'))


def movement_stamp(row):
    arrival = row.get('arrived_at')
    return canonical_time(arrival) if arrival else (
        canonical_time(row['started_at']) + timedelta(minutes=float(row['duration_min']))
    )


def inputs(snapshot, seed):
    lookup = {r[:4]: i for i, r in enumerate(ROUTES)}
    signature = lambda row: (movement_key(row), movement_stamp(row), float(row['duration_min']))
    if Counter(map(signature, snapshot['moves'])) != Counter(map(signature, seed['movements'])):
        raise ValueError('The remote movement rows no longer match the grouped survey export.')
    rows = sorted(snapshot['moves'], key=lambda row: (movement_stamp(row), lookup[movement_key(row)]))
    groups = sorted({movement_stamp(row) for row in rows})
    grouped_counts = Counter(movement_stamp(row) for row in rows)
    if any(n != len(ROUTES) for n in grouped_counts.values()):
        raise ValueError('Survey submission times cannot identify distinct respondent groups.')
    if Counter(row['total_min'] for row in snapshot['meals']) != Counter(row['total_min'] for row in seed['meals']):
        raise ValueError('The remote meal rows no longer match the survey export.')
    meal_groups = [movement_stamp(row) for row in seed['movements'][::len(ROUTES)]]
    if len(meal_groups) != len(seed['meals']) or len(set(meal_groups)) != len(meal_groups):
        raise ValueError('The survey export does not align meal responses with movement groups.')
    meal_by_group = dict(zip(meal_groups, (r['total_min'] for r in seed['meals'])))
    route = np.array([lookup[movement_key(row)] for row in rows])
    movement = np.array([row['duration_min'] for row in rows], dtype=float)
    group = np.array([groups.index(movement_stamp(row)) for row in rows])
    meals = np.array([meal_by_group[key] for key in groups], dtype=float)
    return route, movement, group, meals, groups


def regressors():
    return {
        '5주 · MLE 선형회귀': LinearRegression(),
        '5주 · 베이지안 선형회귀': BayesianRidge(),
        '13주 · 가우시안 프로세스': GaussianProcessRegressor(
            kernel=RBF(1.0) + WhiteKernel(0.5), normalize_y=True, optimizer=None,
        ),
    }


def classifiers():
    return {
        '4주 · Gaussian NB': GaussianNB(),
        '6주 · Fisher LDA': LinearDiscriminantAnalysis(solver='lsqr', shrinkage='auto'),
        '14주 · 퍼셉트론': Perceptron(max_iter=1000, random_state=SEED),
        '14주 · 다층 퍼셉트론': MLPClassifier(
            hidden_layer_sizes=(8,), solver='lbfgs', alpha=1, max_iter=1000, random_state=SEED,
        ),
    }


def logistic(train_x, train_y, test_x, newton):
    x = np.column_stack((np.ones(len(train_x)), train_x))
    test_x = np.column_stack((np.ones(len(test_x)), test_x))
    weights = np.zeros(x.shape[1])
    l2 = np.diag([0] + [0.01] * (x.shape[1] - 1))
    for _ in range(800):
        p = expit(x @ weights)
        gradient = x.T @ (p - train_y) / len(x) + l2 @ weights
        if np.linalg.norm(gradient) < 1e-7:
            break
        if newton:
            hessian = x.T @ (x * (p * (1 - p))[:, None]) / len(x) + l2
            weights -= np.linalg.solve(hessian, gradient)
        else:
            weights -= gradient
    return (expit(test_x @ weights) >= 0.5).astype(int)


def error_metrics(rows, truth):
    return sorted(({
        'model': name,
        'mae': float(np.mean(np.abs(pred - truth))),
        'rmse': float(np.sqrt(np.mean((pred - truth) ** 2))),
    } for name, pred in rows.items()), key=lambda row: row['mae'])


def discrete_information(route, slow):
    def entropy(p):
        p = np.asarray(p)
        nonzero = p > 0
        return float(-(p[nonzero] * np.log2(p[nonzero])).sum())

    counts = np.array([np.bincount(slow[route == i], minlength=2) for i in range(len(ROUTES))])
    weights = counts.sum(axis=1) / len(slow)
    conditional = counts / counts.sum(axis=1, keepdims=True)
    unconditional = entropy(np.bincount(slow, minlength=2) / len(slow))
    after_route = float(sum(w * entropy(p) for w, p in zip(weights, conditional)))
    # Add-one smoothing makes the two class distributions comparable when one class is unobserved.
    fast = int(np.argmin(conditional[:, 1]))
    slowest = int(np.argmax(conditional[:, 1]))
    p = (counts[slowest] + 1) / (counts[slowest].sum() + 2)
    q = (counts[fast] + 1) / (counts[fast].sum() + 2)
    return {
        'entropy': unconditional, 'conditionalEntropy': after_route,
        'mutualInformation': max(0.0, unconditional - after_route),
        'kl': float(np.sum(p * np.log2(p / q))), 'klFrom': ROUTES[slowest][4], 'klTo': ROUTES[fast][4],
    }


def evaluate(snapshot, seed):
    route, actual, group, meals, survey_dates = inputs(snapshot, seed)
    x = np.eye(len(ROUTES))[route]
    slow = (actual > SLOW).astype(int)
    reg = {name: np.full(len(actual), np.nan) for name in ('구간 중앙값', *regressors())}
    classification = {name: np.full(len(actual), np.nan) for name in (
        '전체 다수 클래스', '3주 · 조건부 확률', *classifiers(), '7주 · 로지스틱 GD', '7주 · 로지스틱 뉴턴',
    )}
    meal_predictions = {name: np.full(len(meals), np.nan) for name in ('식사 중앙값', *regressors())}
    k_values = (2, 3, 4, 5)
    clustering = {(model, k): [] for model in ('11주 · K-means', '12주 · GMM') for k in k_values}
    for train, test in GroupKFold(n_splits=FOLDS).split(x, actual, group):
        train_g, test_g = np.unique(group[train]), np.unique(group[test])
        assert not np.intersect1d(train_g, test_g).size
        medians = np.array([np.median(actual[train][route[train] == i]) for i in range(len(ROUTES))])
        reg['구간 중앙값'][test] = medians[route[test]]
        for name, model in regressors().items():
            reg[name][test] = model.fit(x[train], actual[train]).predict(x[test])
        # Respondents measured their general meal duration, so the meal models have only an intercept.
        meal_x = np.zeros((len(meals), 1))
        meal_predictions['식사 중앙값'][test_g] = np.median(meals[train_g])
        for name, model in regressors().items():
            meal_predictions[name][test_g] = model.fit(meal_x[train_g], meals[train_g]).predict(meal_x[test_g])
        prior = slow[train].mean()
        classification['전체 다수 클래스'][test] = int(prior >= 0.5)
        p = [(slow[train][route[train] == i].sum() + 1) / ((route[train] == i).sum() + 2)
             for i in range(len(ROUTES))]
        classification['3주 · 조건부 확률'][test] = (np.asarray(p)[route[test]] >= 0.5).astype(int)
        for name, model in classifiers().items():
            classification[name][test] = model.fit(x[train], slow[train]).predict(x[test])
        classification['7주 · 로지스틱 GD'][test] = logistic(x[train], slow[train], x[test], False)
        classification['7주 · 로지스틱 뉴턴'][test] = logistic(x[train], slow[train], x[test], True)

        # Clustering describes observed durations, independently of the prediction tasks.
        z = np.column_stack((x, (actual - actual[train].mean()) / actual[train].std()))
        for model_name, k in clustering:
            model = KMeans(k, n_init=10, random_state=SEED) if 'K-means' in model_name else GaussianMixture(
                k, covariance_type='diag', reg_covar=0.025, n_init=5, random_state=SEED,
            )
            assignments = model.fit(z[train]).predict(z[test])
            clustering[model_name, k].append(silhouette_score(z[test], assignments))

    if not all(np.isfinite(v).all() for output in (reg, meal_predictions, classification) for v in output.values()):
        raise ValueError('Some observations are missing out-of-fold estimates.')
    regression = error_metrics(reg, actual)
    meal = error_metrics(meal_predictions, meals)
    best = regression[0]['model']
    meal_best = meal[0]['model']
    fit_routes = (np.array([np.median(actual[route == i]) for i in range(len(ROUTES))])
                  if best == '구간 중앙값' else regressors()[best].fit(x, actual).predict(np.eye(len(ROUTES))))
    fit_meal = (np.median(meals) if meal_best == '식사 중앙값'
                else regressors()[meal_best].fit(np.zeros((len(meals), 1)), meals).predict([[0]])[0])
    by_route = [{
        'name': label, 'samples': int((route == i).sum()), 'minutes': float(estimate),
        'mae': float(np.mean(np.abs(reg[best][route == i] - actual[route == i]))),
        'slowPercent': float(100 * slow[route == i].mean()),
    } for i, ((*_, label), estimate) in enumerate(zip(ROUTES, fit_routes))]
    kst = timezone(timedelta(hours=9))
    metric_date = lambda value: value.astimezone(kst).date().isoformat()
    counts = Counter(map(float, meals))
    report = {
        'source': snapshot['source'], 'participants': len(survey_dates),
        'from': metric_date(min(survey_dates)), 'to': metric_date(max(survey_dates)),
        'movementCount': len(actual), 'mealCount': len(meals), 'folds': FOLDS, 'slow': SLOW,
        'regression': regression, 'meal': meal, 'routes': by_route, 'mealMinutes': float(fit_meal),
        'mealCounts': [{'minutes': k, 'count': v} for k, v in sorted(counts.items())],
        'information': discrete_information(route, slow),
        'classification': sorted(({
            'model': name, 'accuracy': float(100 * accuracy_score(slow, pred)),
            'balanced': float(100 * balanced_accuracy_score(slow, pred)),
        } for name, pred in classification.items()), key=lambda v: -v['balanced']),
        'clustering': [{'model': name, 'k': k, 'silhouette': float(np.mean(scores))}
                       for (name, k), scores in clustering.items()],
    }
    profile = {
        'userId': snapshot['target'], 'movementModel': best, 'mealModel': meal_best,
        'movement': [
            {'fromBuilding': a, 'fromFloor': af, 'toBuilding': b, 'toFloor': bf,
             'minutes': round(float(value), 2), 'samples': row['samples']}
            for (a, af, b, bf, _), value, row in zip(ROUTES, fit_routes, by_route)
        ],
        'mealMinutes': round(float(fit_meal), 2),
    }
    return report, profile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('snapshot', type=Path)
    parser.add_argument('--survey', type=Path, default=Path(__file__).resolve().parents[1] / 'data' / 'survey-seed.json')
    parser.add_argument('--report', type=Path, required=True)
    parser.add_argument('--profile', type=Path, required=True)
    args = parser.parse_args()
    report, profile = evaluate(read(args.snapshot), read(args.survey))
    for path, content in ((args.report, report), (args.profile, profile)):
        path.write_text(json.dumps(content, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
