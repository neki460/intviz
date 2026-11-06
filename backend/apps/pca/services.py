"""Метод главных компонент для двух признаков: нагрузка CPU и потребление RAM."""

import numpy as np

from apps.core.numeric import clean_array, clean_float


def sample(rho: float, ram_scale: float, seed: int, size: int) -> np.ndarray:
    """Выборка серверов: CPU ~ N(0, 1), RAM коррелирует с CPU с коэффициентом rho."""
    rng = np.random.default_rng(seed)
    z = rng.standard_normal((size, 2))
    cpu = z[:, 0]
    ram = ram_scale * (rho * z[:, 0] + np.sqrt(1.0 - rho**2) * z[:, 1])
    return np.column_stack([cpu, ram])


def principal_components(points: np.ndarray) -> dict:
    """Собственное разложение выборочной матрицы ковариаций и проекции на PC1."""
    mean = points.mean(axis=0)
    centered = points - mean
    covariance = np.cov(centered, rowvar=False)
    values, vectors = np.linalg.eigh(covariance)
    order = values.argsort()[::-1]
    values = np.clip(values[order], 0.0, None)
    vectors = vectors[:, order]
    # Знак собственного вектора произволен; фиксируем его, чтобы стрелки не прыгали.
    for column in range(vectors.shape[1]):
        vector = vectors[:, column]
        if vector[0] < -1e-12 or (abs(vector[0]) <= 1e-12 and vector[1] < 0):
            vectors[:, column] = -vector
    scores = centered @ vectors
    projections = mean + np.outer(scores[:, 0], vectors[:, 0])
    total = float(values.sum())
    explained = values / total if total > 0 else np.array([1.0, 0.0])
    return {
        "mean": mean,
        "covariance": covariance,
        "eigenvalues": values,
        "components": vectors.T,
        "scores": scores,
        "projections": projections,
        "explained": explained,
    }


def analyze(rho: float, ram_scale: float, seed: int, size: int) -> dict:
    points = sample(rho, ram_scale, seed, size)
    pca = principal_components(points)
    explained = pca["explained"]
    return {
        "rho": rho,
        "ram_scale": ram_scale,
        "seed": seed,
        "size": size,
        "points": clean_array(points, 6),
        "projections": clean_array(pca["projections"], 6),
        "mean": clean_array(pca["mean"], 6),
        "covariance": clean_array(pca["covariance"], 6),
        "eigenvalues": clean_array(pca["eigenvalues"], 6),
        "components": clean_array(pca["components"], 6),
        "explained": clean_array(explained, 6),
        "loss": clean_float(1.0 - explained[0], 6),
        "sample_correlation": clean_float(np.corrcoef(points, rowvar=False)[0, 1], 6),
    }
