"""Градиентный спуск для f(x, y) = x² + k·y² и проверка условия η < 2/k."""

import numpy as np

K = 10.0


def grad(w: np.ndarray) -> np.ndarray:
    return np.array([2 * w[0], 2 * K * w[1]])


def descend(rate: float, steps: int = 100) -> np.ndarray:
    w = np.array([2.5, 1.5])
    for _ in range(steps):
        w = w - rate * grad(w)
        if np.linalg.norm(w) > 1e8:
            break
    return w


# Для f = x² + k·y² производная по y равна 2k·y, поэтому граница шага — η < 2/(2k) = 1/k.
for rate in (0.01, 0.09, 0.1, 0.11):
    w = descend(rate)
    print(f"η = {rate:<5} → w = {np.round(w, 4)}, |w| = {np.linalg.norm(w):.3g}")
