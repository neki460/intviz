"""Сравнение роста функций и числа сравнений в алгоритмах сортировки."""

import random
from functools import cache

import numpy as np

from apps.core.formulas import parse_formula
from apps.core.numeric import clean_array

OPERATIONS_PER_SECOND = 1e9
SIZES = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000]
QUADRATIC_LIMIT = 2000


def bubble_sort(values: list) -> tuple[list, int]:
    items = list(values)
    comparisons = 0
    for end in range(len(items) - 1, 0, -1):
        swapped = False
        for index in range(end):
            comparisons += 1
            if items[index] > items[index + 1]:
                items[index], items[index + 1] = items[index + 1], items[index]
                swapped = True
        if not swapped:
            break
    return items, comparisons


def insertion_sort(values: list) -> tuple[list, int]:
    items = list(values)
    comparisons = 0
    for index in range(1, len(items)):
        current = items[index]
        position = index - 1
        while position >= 0:
            comparisons += 1
            if items[position] <= current:
                break
            items[position + 1] = items[position]
            position -= 1
        items[position + 1] = current
    return items, comparisons


def merge_sort(values: list) -> tuple[list, int]:
    comparisons = 0

    def sort(items: list) -> list:
        nonlocal comparisons
        if len(items) <= 1:
            return items
        middle = len(items) // 2
        left, right = sort(items[:middle]), sort(items[middle:])
        merged = []
        i = j = 0
        while i < len(left) and j < len(right):
            comparisons += 1
            if left[i] <= right[j]:
                merged.append(left[i])
                i += 1
            else:
                merged.append(right[j])
                j += 1
        merged.extend(left[i:])
        merged.extend(right[j:])
        return merged

    return sort(list(values)), comparisons


def quick_sort(values: list) -> tuple[list, int]:
    items = list(values)
    comparisons = 0
    rng = random.Random(0)
    stack = [(0, len(items) - 1)]
    while stack:
        low, high = stack.pop()
        if low >= high:
            continue
        pivot_index = rng.randint(low, high)
        items[pivot_index], items[high] = items[high], items[pivot_index]
        pivot = items[high]
        border = low
        for index in range(low, high):
            comparisons += 1
            if items[index] < pivot:
                items[index], items[border] = items[border], items[index]
                border += 1
        items[border], items[high] = items[high], items[border]
        stack.append((low, border - 1))
        stack.append((border + 1, high))
    return items, comparisons


ALGORITHMS = [
    {"id": "bubble", "title": "Пузырьком", "complexity": "O(n²)", "sort": bubble_sort},
    {"id": "insertion", "title": "Вставками", "complexity": "O(n²)", "sort": insertion_sort},
    {"id": "merge", "title": "Слиянием", "complexity": "O(n log n)", "sort": merge_sort},
    {"id": "quick", "title": "Быстрая", "complexity": "O(n log n)", "sort": quick_sort},
]
QUADRATIC = {"bubble", "insertion"}


def random_array(size: int) -> list[int]:
    rng = random.Random(size)
    return [rng.randint(0, 1_000_000) for _ in range(size)]


@cache
def measure(algorithm_id: str, size: int) -> int:
    algorithm = next(item for item in ALGORITHMS if item["id"] == algorithm_id)
    _, comparisons = algorithm["sort"](random_array(size))
    return comparisons


def sorting_report() -> dict:
    algorithms = []
    for algorithm in ALGORITHMS:
        limit = QUADRATIC_LIMIT if algorithm["id"] in QUADRATIC else max(SIZES)
        algorithms.append(
            {
                "id": algorithm["id"],
                "title": algorithm["title"],
                "complexity": algorithm["complexity"],
                "points": [
                    {"n": size, "comparisons": measure(algorithm["id"], size)}
                    for size in SIZES
                    if size <= limit
                ],
            }
        )
    return {"sizes": SIZES, "quadratic_limit": QUADRATIC_LIMIT, "algorithms": algorithms}


def sample_sizes(n_max: int, points: int, spacing: str) -> np.ndarray:
    grid = np.linspace(1, n_max, points) if spacing == "linear" else np.geomspace(1, n_max, points)
    return np.unique(grid.round()).astype(float)


def log10_values(values: np.ndarray) -> np.ndarray:
    """Десятичный логарифм для логарифмической оси: переполнение даёт 400, неположительные — NaN."""
    with np.errstate(divide="ignore", invalid="ignore"):
        logs = np.log10(np.where(values > 0, values, np.nan))
    return np.where(np.isposinf(values), 400.0, logs)


def curves(n_max: int, points: int, expression: str | None, spacing: str = "log") -> dict:
    n = sample_sizes(n_max, points, spacing)
    series = [
        {"id": "n", "title": "n", "latex": "n", "values": clean_array(n, 4)},
        {
            "id": "n_log_n",
            "title": "n log₂ n",
            "latex": r"n \log_2 n",
            "values": clean_array(n * np.log2(n), 4),
        },
        {"id": "n2", "title": "n²", "latex": "n^{2}", "values": clean_array(n**2, 4)},
    ]
    if expression:
        parsed = parse_formula(expression, ("n",))
        with np.errstate(over="ignore", invalid="ignore", divide="ignore"):
            values = np.asarray(parsed.function()(n), dtype=float)
        series.append(
            {
                "id": "custom",
                "title": parsed.source,
                "latex": parsed.latex,
                "values": clean_array(values, 4),
                "log10": clean_array(log10_values(values), 6),
            }
        )
    for item in series:
        last = item["values"][-1]
        item["seconds"] = None if last is None else clean_array(last / OPERATIONS_PER_SECOND, 12)
    return {
        "n": clean_array(n, 0),
        "n_max": int(n[-1]),
        "operations_per_second": OPERATIONS_PER_SECOND,
        "series": series,
    }
