import math

import numpy as np
import pytest

from apps.linear.services import PRESETS, analyze, eigenvalues

MATRICES = [
    [[2, 1], [1, 2]],
    [[3, 0], [0, -1]],
    [[1, 2], [3, 4]],
    [[0, -1], [1, 0]],
    [[1, 1], [0, 1]],
    [[0.5, -2], [1.5, 3]],
]


def complex_values(result):
    return [complex(item["re"], item["im"]) for item in result["eigenvalues"]]


@pytest.mark.parametrize("rows", MATRICES)
def test_determinant_and_trace_match_numpy(rows):
    result = analyze(rows)
    assert result["determinant"] == pytest.approx(np.linalg.det(rows), abs=1e-6)
    assert result["trace"] == pytest.approx(np.trace(rows), abs=1e-6)


@pytest.mark.parametrize("rows", MATRICES)
def test_vieta_relations(rows):
    result = analyze(rows)
    first, second = complex_values(result)
    assert (first * second).real == pytest.approx(result["determinant"], abs=1e-6)
    assert (first + second).real == pytest.approx(result["trace"], abs=1e-6)


@pytest.mark.parametrize("rows", MATRICES)
def test_eigenvalues_match_numpy(rows):
    expected = sorted(np.linalg.eigvals(np.array(rows, float)), key=lambda v: (v.real, v.imag))
    actual = sorted(complex_values(analyze(rows)), key=lambda v: (v.real, v.imag))
    assert actual == pytest.approx(expected, abs=1e-6)


@pytest.mark.parametrize(
    "rows", [[[2, 1], [1, 2]], [[3, 0], [0, -1]], [[1, 2], [3, 4]], [[4, 1], [2, 3]]]
)
def test_eigenvectors_satisfy_definition(rows):
    matrix = np.array(rows, float)
    for item in analyze(rows)["eigenvectors"]:
        vector = np.array(item["vector"])
        assert np.linalg.norm(vector) == pytest.approx(1, abs=1e-6)
        assert matrix @ vector == pytest.approx(item["value"] * vector, abs=1e-5)


def test_symmetric_matrix_has_orthogonal_eigenvectors():
    first, second = analyze([[2, 1], [1, 2]])["eigenvectors"]
    assert np.dot(first["vector"], second["vector"]) == pytest.approx(0, abs=1e-6)
    assert [first["value"], second["value"]] == [3, 1]


def test_rotation_has_complex_eigenvalues_and_no_real_directions():
    result = analyze([[0, -1], [1, 0]])
    assert complex_values(result) == [1j, -1j]
    assert result["eigenvectors"] == []
    assert result["kind"]["id"] == "rotation"
    assert result["kind"]["angle"] == pytest.approx(90)


def test_rotation_preset_is_45_degrees():
    rows = next(item["matrix"] for item in PRESETS if item["id"] == "rotation")
    result = analyze(rows)
    assert result["kind"]["id"] == "rotation"
    assert result["kind"]["angle"] == pytest.approx(45, abs=0.01)
    assert result["area_factor"] == pytest.approx(1, abs=1e-3)


def test_reflection_reverses_orientation():
    result = analyze([[1, 0], [0, -1]])
    assert result["kind"]["id"] == "reflection"
    assert result["kind"]["axis"] == pytest.approx(0)
    assert result["orientation"] == "reversed"
    assert result["determinant"] == -1


def test_reflection_about_diagonal():
    result = analyze([[0, 1], [1, 0]])
    assert result["kind"]["id"] == "reflection"
    assert result["kind"]["axis"] == pytest.approx(45)


def test_shear_has_single_eigen_direction():
    result = analyze([[1, 1], [0, 1]])
    assert result["kind"]["id"] == "shear"
    assert complex_values(result) == [1, 1]
    assert len(result["eigenvectors"]) == 1
    assert result["eigenvectors"][0]["vector"] == pytest.approx([1, 0])


def test_axis_scaling():
    result = analyze([[2, 0], [0, 0.5]])
    assert result["kind"]["id"] == "scaling"
    assert result["area_factor"] == 1
    assert [item["vector"] for item in result["eigenvectors"]] == [[1, 0], [0, 1]]


def test_uniform_scaling_makes_every_vector_eigen():
    result = analyze([[3, 0], [0, 3]])
    assert result["kind"]["id"] == "uniform_scaling"
    assert result["every_vector_is_eigen"] is True
    assert result["eigenvectors"] == []
    assert result["area_factor"] == 9


def test_identity():
    result = analyze([[1, 0], [0, 1]])
    assert result["kind"]["id"] == "identity"
    assert result["every_vector_is_eigen"] is True
    assert result["inverse"] == [[1, 0], [0, 1]]


def test_rotation_with_scaling():
    result = analyze([[1, -1], [1, 1]])
    assert result["kind"]["id"] == "rotation_scaling"
    assert result["kind"]["angle"] == pytest.approx(45)
    assert result["kind"]["scale"] == pytest.approx(math.sqrt(2))
    assert result["determinant"] == pytest.approx(2)


def test_singular_matrix_collapses_plane():
    result = analyze([[1, 0.5], [2, 1]])
    assert result["determinant"] == 0
    assert result["orientation"] == "collapsed"
    assert result["kind"]["id"] == "singular"
    assert result["inverse"] is None
    assert 0 in [item["value"] for item in result["eigenvectors"]]


def test_zero_matrix():
    result = analyze([[0, 0], [0, 0]])
    assert result["kind"]["id"] == "singular"
    assert result["every_vector_is_eigen"] is True


def test_symmetric_matrix_is_recognised():
    result = analyze([[2, 1], [1, 2]])
    assert result["kind"]["id"] == "symmetric"


def test_titles_use_decimal_comma():
    assert analyze([[2, 0], [0, 0.5]])["kind"]["title"] == "Растяжение по осям: ×2 и ×0,5"
    assert analyze([[1, -1], [1, 1]])["kind"]["title"] == "Поворот на 45° и растяжение в 1,41 раза"


def test_general_matrix_and_inverse():
    rows = [[1, 2], [3, 4]]
    result = analyze(rows)
    assert result["kind"]["id"] == "general"
    assert np.array(result["inverse"]) @ np.array(rows) == pytest.approx(np.eye(2), abs=1e-5)


def test_eigenvector_sign_convention():
    for item in (
        analyze([[3, 0], [0, -1]])["eigenvectors"] + analyze([[2, 1], [1, 2]])["eigenvectors"]
    ):
        first = next(component for component in item["vector"] if abs(component) > 1e-9)
        assert first > 0


def test_eigenvalues_helper_orders_real_roots():
    assert eigenvalues(5, 6) == [3, 2]


@pytest.mark.parametrize("preset", PRESETS, ids=lambda item: item["id"])
def test_presets_are_classified_as_named(preset):
    kind = analyze(preset["matrix"])["kind"]["id"]
    assert kind == preset["id"]


def test_presets_endpoint(api):
    body = api.get("/api/linear/presets/").json()
    assert [item["id"] for item in body["presets"]] == [item["id"] for item in PRESETS]


def test_analyze_endpoint(api):
    response = api.post("/api/linear/analyze/", {"matrix": [[2, 1], [1, 2]]}, format="json")
    assert response.status_code == 200
    body = response.json()
    assert body["determinant"] == 3
    assert len(body["eigenvectors"]) == 2


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"matrix": [[1, 0]]},
        {"matrix": [[1, 0, 0], [0, 1, 0]]},
        {"matrix": [[1, "x"], [0, 1]]},
        {"matrix": [[101, 0], [0, 1]]},
    ],
)
def test_analyze_endpoint_rejects_invalid_input(api, body):
    response = api.post("/api/linear/analyze/", body, format="json")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "validation_error"
