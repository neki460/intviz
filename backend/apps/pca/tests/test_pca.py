import numpy as np
import pytest

from apps.pca.services import analyze, principal_components, sample


def as_arrays(result):
    return {key: np.array(value) for key, value in result.items() if isinstance(value, list)}


def test_sample_shape():
    assert sample(0.5, 1.0, 1, 160).shape == (160, 2)


def test_sample_is_deterministic():
    assert np.array_equal(sample(0.5, 1.0, 7, 50), sample(0.5, 1.0, 7, 50))


def test_different_seeds_give_different_samples():
    assert not np.array_equal(sample(0.5, 1.0, 1, 50), sample(0.5, 1.0, 2, 50))


def test_sample_correlation_follows_rho():
    points = sample(0.8, 1.0, 3, 5000)
    assert np.corrcoef(points, rowvar=False)[0, 1] == pytest.approx(0.8, abs=0.03)


def test_ram_scale_changes_spread():
    points = sample(0.0, 2.0, 3, 5000)
    assert points[:, 1].std() == pytest.approx(2.0, rel=0.05)


def test_eigenvalues_sorted_and_non_negative():
    values = np.array(analyze(0.3, 1.0, 3, 160)["eigenvalues"])
    assert values[0] >= values[1] >= 0


def test_components_are_orthonormal():
    components = np.array(analyze(0.6, 1.4, 3, 160)["components"])
    assert components @ components.T == pytest.approx(np.eye(2), abs=1e-5)


def test_covariance_matches_numpy():
    result = analyze(0.6, 1.0, 5, 160)
    points = np.array(result["points"])
    assert np.array(result["covariance"]) == pytest.approx(np.cov(points, rowvar=False), abs=1e-4)


def test_eigen_equation_holds():
    data = as_arrays(analyze(-0.4, 1.2, 9, 160))
    for value, vector in zip(data["eigenvalues"], data["components"], strict=True):
        assert data["covariance"] @ vector == pytest.approx(value * vector, abs=1e-4)


def test_explained_sums_to_one_and_loss_matches():
    result = analyze(0.8, 1.0, 3, 160)
    assert sum(result["explained"]) == pytest.approx(1.0)
    assert result["loss"] == pytest.approx(1 - result["explained"][0], abs=1e-6)


@pytest.mark.parametrize("rho", [0.9, -0.9])
def test_strong_correlation_concentrates_variance(rho):
    assert analyze(rho, 1.0, 3, 160)["explained"][0] > 0.85


def test_explained_grows_with_correlation():
    shares = [analyze(rho, 1.0, 3, 400)["explained"][0] for rho in (0.0, 0.4, 0.8, 0.95)]
    assert shares == sorted(shares)


def test_negative_correlation_gives_negative_slope():
    first = analyze(-0.8, 1.0, 3, 160)["components"][0]
    assert first[0] > 0
    assert first[1] < 0


def test_large_ram_scale_turns_pc1_to_ram_axis():
    first = analyze(0.0, 2.0, 3, 1000)["components"][0]
    assert abs(first[1]) > 0.95


def test_first_component_points_right():
    for seed in range(5):
        assert analyze(0.5, 1.0, seed, 160)["components"][0][0] >= 0


def test_projections_lie_on_first_component_line():
    data = as_arrays(analyze(0.7, 1.0, 3, 160))
    offsets = data["projections"] - data["mean"]
    direction = data["components"][0]
    cross = offsets[:, 0] * direction[1] - offsets[:, 1] * direction[0]
    assert np.abs(cross).max() < 1e-4


def test_residuals_are_orthogonal_to_first_component():
    data = as_arrays(analyze(0.7, 1.0, 3, 160))
    residuals = data["points"] - data["projections"]
    assert np.abs(residuals @ data["components"][0]).max() < 1e-4


def test_score_variance_equals_eigenvalue():
    points = sample(0.5, 1.3, 4, 300)
    pca = principal_components(points)
    assert pca["scores"].var(axis=0, ddof=1) == pytest.approx(pca["eigenvalues"])


def test_constant_points_do_not_break():
    pca = principal_components(np.ones((10, 2)))
    assert pca["explained"].tolist() == [1.0, 0.0]
    assert np.isfinite(pca["projections"]).all()


def test_endpoint_uses_defaults(api):
    response = api.post("/api/pca/analyze/", {}, format="json")
    assert response.status_code == 200
    body = response.json()
    assert len(body["points"]) == 160
    assert body["rho"] == 0.8
    assert len(body["projections"]) == 160


def test_endpoint_respects_size(api):
    response = api.post("/api/pca/analyze/", {"size": 25, "seed": 4}, format="json")
    assert len(response.json()["points"]) == 25


@pytest.mark.parametrize(
    "body",
    [{"rho": 1}, {"rho": -0.99}, {"ram_scale": 0.1}, {"ram_scale": 5}, {"size": 5}, {"seed": -1}],
)
def test_endpoint_rejects_invalid_parameters(api, body):
    response = api.post("/api/pca/analyze/", body, format="json")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "validation_error"
