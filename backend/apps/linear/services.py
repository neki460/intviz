"""Линейное преобразование плоскости матрицей 2×2: определитель, собственные векторы, тип."""

import math

import numpy as np

from apps.core.numeric import clean_array, clean_float

TOLERANCE = 1e-9

PRESETS = [
    {"id": "identity", "title": "Тождественное", "matrix": [[1, 0], [0, 1]]},
    {
        "id": "rotation",
        "title": "Поворот на 45°",
        "matrix": [[0.7071, -0.7071], [0.7071, 0.7071]],
    },
    {"id": "scaling", "title": "Растяжение", "matrix": [[2, 0], [0, 0.5]]},
    {"id": "shear", "title": "Сдвиг", "matrix": [[1, 1], [0, 1]]},
    {"id": "reflection", "title": "Отражение", "matrix": [[1, 0], [0, -1]]},
    {"id": "rotation_scaling", "title": "Поворот с растяжением", "matrix": [[1, -1], [1, 1]]},
    {"id": "symmetric", "title": "Симметричная", "matrix": [[2, 1], [1, 2]]},
    {"id": "singular", "title": "Проекция (det = 0)", "matrix": [[1, 0.5], [2, 1]]},
]


def eigenvalues(trace: float, determinant: float) -> list[complex]:
    """Корни характеристического уравнения λ² − tr·λ + det = 0, по убыванию вещественной части."""
    discriminant = trace**2 - 4 * determinant
    if discriminant >= -TOLERANCE:
        root = math.sqrt(max(discriminant, 0.0))
        return [complex((trace + root) / 2), complex((trace - root) / 2)]
    root = math.sqrt(-discriminant)
    return [complex(trace / 2, root / 2), complex(trace / 2, -root / 2)]


def normalize(vector: np.ndarray) -> np.ndarray:
    """Единичный вектор с первой ненулевой координатой больше нуля."""
    vector = vector / np.linalg.norm(vector)
    for component in vector:
        if abs(component) > TOLERANCE:
            return vector if component > 0 else -vector
    return vector


def eigenvectors(matrix: np.ndarray, values: list[complex]) -> list[tuple[float, np.ndarray]]:
    """Вещественные собственные направления: ядро матрицы A − λI для каждого вещественного λ."""
    result: list[tuple[float, np.ndarray]] = []
    for value in values:
        if abs(value.imag) > TOLERANCE:
            continue
        shifted = matrix - value.real * np.eye(2)
        if np.allclose(shifted, 0, atol=TOLERANCE):
            continue
        _, _, vt = np.linalg.svd(shifted)
        vector = normalize(vt[-1])
        duplicate = any(abs(vector @ known) > 1 - 1e-7 for _, known in result)
        if not duplicate:
            result.append((value.real, vector))
    return result


def ru(value: float, digits: int = 1) -> str:
    """Число с десятичной запятой для подписи на русском."""
    text = f"{value:.{digits}f}".rstrip("0").rstrip(".") if digits else f"{value:.0f}"
    return text.replace(".", ",").replace("-", "−")


def classify(matrix: np.ndarray, determinant: float) -> dict:
    a, b = matrix[0]
    c, d = matrix[1]
    orthogonal = np.allclose(matrix.T @ matrix, np.eye(2), atol=1e-4)
    if abs(determinant) < TOLERANCE:
        return {"id": "singular", "title": "Вырожденное: плоскость сжимается в прямую"}
    if np.allclose(matrix, np.eye(2), atol=TOLERANCE):
        return {"id": "identity", "title": "Тождественное"}
    if orthogonal and determinant > 0:
        angle = math.degrees(math.atan2(c, a))
        return {"id": "rotation", "title": f"Поворот на {ru(angle)}°", "angle": angle}
    if orthogonal:
        axis = math.degrees(math.atan2(c, a)) / 2
        return {
            "id": "reflection",
            "title": f"Отражение относительно оси под углом {ru(axis)}°",
            "axis": axis,
        }
    if abs(a - d) < TOLERANCE and abs(b + c) < TOLERANCE:
        scale = math.hypot(a, c)
        angle = math.degrees(math.atan2(c, a))
        if abs(b) < TOLERANCE:
            return {
                "id": "uniform_scaling",
                "title": f"Подобие с коэффициентом {ru(a, 3)}",
                "scale": a,
            }
        return {
            "id": "rotation_scaling",
            "title": f"Поворот на {ru(angle)}° и растяжение в {ru(scale, 2)} раза",
            "angle": angle,
            "scale": scale,
        }
    if abs(b) < TOLERANCE and abs(c) < TOLERANCE:
        return {"id": "scaling", "title": f"Растяжение по осям: ×{ru(a, 3)} и ×{ru(d, 3)}"}
    if abs(b - c) < TOLERANCE:
        return {
            "id": "symmetric",
            "title": "Симметричное: растяжение вдоль двух перпендикулярных направлений",
        }
    if abs(determinant - 1) < TOLERANCE and abs(a + d - 2) < TOLERANCE:
        return {"id": "shear", "title": "Сдвиг (трансвекция)"}
    return {"id": "general", "title": "Общее линейное преобразование"}


def analyze(rows) -> dict:
    matrix = np.array(rows, dtype=float)
    determinant = float(np.linalg.det(matrix))
    if abs(determinant) < TOLERANCE:
        determinant = 0.0
    trace = float(np.trace(matrix))
    values = eigenvalues(trace, determinant)
    vectors = eigenvectors(matrix, values)
    scalar = np.allclose(matrix, matrix[0, 0] * np.eye(2), atol=TOLERANCE)
    inverse = None if determinant == 0 else clean_array(np.linalg.inv(matrix), 10)
    return {
        "matrix": clean_array(matrix, 10),
        "determinant": clean_float(determinant, 10),
        "trace": clean_float(trace, 10),
        "area_factor": clean_float(abs(determinant), 10),
        "orientation": "collapsed"
        if determinant == 0
        else ("preserved" if determinant > 0 else "reversed"),
        "eigenvalues": [
            {"re": clean_float(v.real, 10), "im": clean_float(v.imag, 10)} for v in values
        ],
        "eigenvectors": [
            {"value": clean_float(v, 10), "vector": clean_array(vec, 10)} for v, vec in vectors
        ],
        "every_vector_is_eigen": bool(scalar),
        "kind": classify(matrix, determinant),
        "inverse": inverse,
    }
