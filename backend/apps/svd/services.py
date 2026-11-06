"""Сжатие полутонового изображения усечённым сингулярным разложением."""

import hashlib
from collections import OrderedDict

import numpy as np
from PIL import Image

from apps.core.images import encode_png, open_grayscale
from apps.core.numeric import clean_array, clean_float

SIZE = 96
CACHE_SIZE = 32

_cache: OrderedDict[str, tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]] = OrderedDict()


def prepare(data: str) -> np.ndarray:
    """Квадрат из центра изображения, уменьшенный до SIZE×SIZE, яркости в [0, 1]."""
    image = open_grayscale(data)
    side = min(image.size)
    left = (image.width - side) // 2
    top = (image.height - side) // 2
    square = image.crop((left, top, left + side, top + side))
    if square.size != (SIZE, SIZE):
        square = square.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    return np.asarray(square, dtype=float) / 255.0


def decompose(data: str) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Матрица изображения и её SVD; результат кешируется по содержимому изображения."""
    key = hashlib.sha256(data.encode("utf-8")).hexdigest()
    if key in _cache:
        _cache.move_to_end(key)
        return _cache[key]
    matrix = prepare(data)
    u, s, vt = np.linalg.svd(matrix, full_matrices=False)
    _cache[key] = (matrix, u, s, vt)
    if len(_cache) > CACHE_SIZE:
        _cache.popitem(last=False)
    return _cache[key]


def low_rank(u: np.ndarray, s: np.ndarray, vt: np.ndarray, k: int) -> np.ndarray:
    return (u[:, :k] * s[:k]) @ vt[:k, :]


def relative_error(s: np.ndarray, k: int) -> float:
    """По теореме Эккарта — Янга: ‖A − A_k‖_F / ‖A‖_F через отброшенные сингулярные числа."""
    total = float(np.sum(s**2))
    return float(np.sqrt(np.sum(s[k:] ** 2) / total)) if total > 0 else 0.0


def to_pixels(matrix: np.ndarray) -> np.ndarray:
    return np.clip(np.round(matrix * 255), 0, 255).astype(np.uint8)


def compress(data: str, k: int) -> dict:
    matrix, u, s, vt = decompose(data)
    k = min(k, len(s))
    approximation = low_rank(u, s, vt, k)
    rows, columns = matrix.shape
    stored = k * (rows + columns + 1)
    total = rows * columns
    rank = int(np.count_nonzero(s > s[0] * 1e-10)) if s[0] > 0 else 0
    return {
        "size": SIZE,
        "k": k,
        "rank": rank,
        "original": encode_png(to_pixels(matrix)),
        "compressed": encode_png(to_pixels(approximation)),
        "singular_values": clean_array(s, 6),
        "stored": stored,
        "total": total,
        "ratio": clean_float(total / stored, 4),
        "error": clean_float(relative_error(s, k), 6),
    }
