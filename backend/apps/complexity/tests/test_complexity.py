import math
import random

import pytest

from apps.complexity.services import (
    ALGORITHMS,
    QUADRATIC_LIMIT,
    SIZES,
    bubble_sort,
    curves,
    insertion_sort,
    measure,
    merge_sort,
    quick_sort,
    sorting_report,
)
from apps.core.formulas import FormulaError

SORTS = [bubble_sort, insertion_sort, merge_sort, quick_sort]


@pytest.mark.parametrize("sort", SORTS, ids=lambda sort: sort.__name__)
@pytest.mark.parametrize("size", [0, 1, 2, 7, 100])
def test_sorts_return_sorted_copy(sort, size):
    values = [random.Random(size).randint(-50, 50) for _ in range(size)]
    result, comparisons = sort(values)
    assert result == sorted(values)
    assert comparisons >= 0


@pytest.mark.parametrize("sort", [bubble_sort, insertion_sort], ids=lambda sort: sort.__name__)
def test_quadratic_sorts_need_n_minus_one_comparisons_on_sorted_input(sort):
    _, comparisons = sort(list(range(100)))
    assert comparisons == 99


def test_bubble_sort_worst_case_is_n_squared_over_two():
    _, comparisons = bubble_sort(list(range(100, 0, -1)))
    assert comparisons == 100 * 99 // 2


def test_insertion_sort_worst_case_is_n_squared_over_two():
    _, comparisons = insertion_sort(list(range(100, 0, -1)))
    assert comparisons == 100 * 99 // 2


def test_merge_sort_stays_within_n_log_n():
    size = 1024
    _, comparisons = merge_sort([random.Random(1).random() for _ in range(size)])
    assert comparisons <= size * math.log2(size)


def test_fast_sorts_beat_quadratic_on_random_data():
    assert measure("merge", 2000) < measure("insertion", 2000) / 50
    assert measure("quick", 2000) < measure("bubble", 2000) / 50


def test_measure_is_deterministic():
    assert measure("quick", 500) == measure("quick", 500)


def test_report_limits_quadratic_sizes():
    report = sorting_report()
    by_id = {item["id"]: item for item in report["algorithms"]}
    assert max(point["n"] for point in by_id["bubble"]["points"]) == QUADRATIC_LIMIT
    assert max(point["n"] for point in by_id["merge"]["points"]) == max(SIZES)
    assert len(report["algorithms"]) == len(ALGORITHMS)


def test_curves_contain_reference_series():
    result = curves(1000, 50, None)
    series = {item["id"]: item for item in result["series"]}
    assert set(series) == {"n", "n_log_n", "n2"}
    last = result["n"][-1]
    assert last == 1000
    assert series["n2"]["values"][-1] == pytest.approx(last**2)
    assert series["n_log_n"]["values"][-1] == pytest.approx(last * math.log2(last))


def test_curves_are_increasing():
    result = curves(5000, 80, None)
    for item in result["series"]:
        values = item["values"]
        assert all(later >= earlier for earlier, later in zip(values, values[1:], strict=False))


def test_curves_with_custom_formula():
    result = curves(100, 20, "n*log(n)")
    custom = result["series"][-1]
    assert custom["id"] == "custom"
    assert custom["values"][-1] == pytest.approx(100 * math.log(100), rel=1e-6)


def test_curves_reject_wrong_variable():
    with pytest.raises(FormulaError):
        curves(100, 20, "x^2")


def test_sorts_endpoint(api):
    response = api.get("/api/complexity/sorts/")
    assert response.status_code == 200
    assert response.json()["quadratic_limit"] == QUADRATIC_LIMIT


def test_curves_endpoint(api):
    response = api.post(
        "/api/complexity/curves/", {"n_max": 500, "expression": "n^2/2"}, format="json"
    )
    assert response.status_code == 200
    assert response.json()["series"][-1]["latex"] == r"\frac{n^{2}}{2}"


@pytest.mark.parametrize(
    "body",
    [{"n_max": 5}, {"n_max": 20_000_000}, {"points": 1}, {"points": 1000}, {"spacing": "cubic"}],
)
def test_curves_endpoint_rejects_invalid_parameters(api, body):
    response = api.post("/api/complexity/curves/", body, format="json")
    assert response.status_code == 400


def test_linear_spacing_is_uniform():
    n = curves(1000, 11, None, "linear")["n"]
    assert n[0] == 1
    assert n[-1] == 1000
    steps = {round(b - a) for a, b in zip(n, n[1:], strict=False)}
    assert steps <= {99, 100, 101}


def test_custom_series_reports_overflow_in_log_scale():
    series = curves(10_000_000, 50, "2^n", "linear")["series"][-1]
    assert series["log10"][0] == pytest.approx(math.log10(2))
    assert series["log10"][-1] == 400
    assert series["values"][-1] is None


def test_custom_series_skips_non_positive_values_in_log_scale():
    series = curves(100, 20, "n - 50", "linear")["series"][-1]
    assert series["log10"][0] is None
    assert series["log10"][-1] == pytest.approx(math.log10(50))


def test_curves_endpoint_accepts_large_n(api):
    response = api.post(
        "/api/complexity/curves/",
        {"n_max": 10_000_000, "points": 240, "expression": "n*log(n)", "spacing": "linear"},
        format="json",
    )
    assert response.status_code == 200
    assert response.json()["n"][-1] == 10_000_000


def test_time_at_billion_operations_per_second():
    from apps.complexity.services import curves

    result = curves(1000, 10, None, "linear")
    by_id = {item["id"]: item for item in result["series"]}
    assert result["n_max"] == 1000
    assert by_id["n2"]["seconds"] == pytest.approx(1e6 / 1e9)
    assert by_id["n"]["seconds"] == pytest.approx(1e-6)
