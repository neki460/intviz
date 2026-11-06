import base64
import io

import numpy as np
import pytest
from PIL import Image

from apps.core.errors import ApiError
from apps.svd.services import SIZE, _cache, compress, decompose, low_rank, prepare, relative_error


def encode(pixels: np.ndarray, image_format: str = "PNG") -> str:
    buffer = io.BytesIO()
    Image.fromarray(pixels.astype(np.uint8)).save(buffer, format=image_format)
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


def decode(data_url: str) -> np.ndarray:
    raw = base64.b64decode(data_url.split(",", 1)[1])
    return np.asarray(Image.open(io.BytesIO(raw)).convert("L"))


def sample_image(seed: int = 0) -> np.ndarray:
    rng = np.random.default_rng(seed)
    gradient = np.add.outer(np.arange(SIZE), np.arange(SIZE)) * 255 / (2 * SIZE)
    noise = rng.integers(0, 60, size=(SIZE, SIZE))
    return np.clip(gradient + noise, 0, 255)


IMAGE = encode(sample_image())


def test_prepare_returns_unit_square():
    matrix = prepare(IMAGE)
    assert matrix.shape == (SIZE, SIZE)
    assert 0 <= matrix.min() <= matrix.max() <= 1


def test_prepare_crops_center_of_wide_image():
    wide = np.zeros((96, 288), dtype=np.uint8)
    wide[:, 96:192] = 255
    assert prepare(encode(wide)).min() > 0.95


def test_prepare_resizes_large_image():
    assert prepare(encode(np.full((400, 300), 128))).shape == (SIZE, SIZE)


def test_prepare_accepts_rgb_and_jpeg():
    rgb = np.dstack([sample_image(), sample_image(), sample_image()])
    assert prepare(encode(rgb, "JPEG")).shape == (SIZE, SIZE)


@pytest.mark.parametrize("data", ["not base64!", base64.b64encode(b"plain text").decode()])
def test_invalid_image_is_rejected(data):
    with pytest.raises(ApiError) as error:
        prepare(data)
    assert error.value.error_code == "invalid_image"


def test_svd_reconstructs_matrix():
    matrix, u, s, vt = decompose(IMAGE)
    assert low_rank(u, s, vt, len(s)) == pytest.approx(matrix, abs=1e-9)


def test_singular_values_are_sorted():
    values = compress(IMAGE, 8)["singular_values"]
    assert values == sorted(values, reverse=True)
    assert len(values) == SIZE


def test_error_decreases_with_rank():
    errors = [compress(IMAGE, k)["error"] for k in (1, 4, 16, 48, 96)]
    assert errors == sorted(errors, reverse=True)
    assert errors[-1] == pytest.approx(0, abs=1e-6)


def test_error_matches_frobenius_norm():
    matrix, u, s, vt = decompose(IMAGE)
    for k in (1, 5, 20):
        direct = np.linalg.norm(matrix - low_rank(u, s, vt, k)) / np.linalg.norm(matrix)
        assert relative_error(s, k) == pytest.approx(direct)


def test_rank_one_image_is_exact_with_one_layer():
    column = np.linspace(40, 220, SIZE)
    row = np.linspace(0.3, 1.0, SIZE)
    result = compress(encode(np.outer(column, row).round()), 1)
    assert result["error"] < 0.01


def test_low_rank_beats_random_truncation():
    matrix, u, s, vt = decompose(IMAGE)
    best = np.linalg.norm(matrix - low_rank(u, s, vt, 5))
    rng = np.random.default_rng(1)
    q, _ = np.linalg.qr(rng.standard_normal((SIZE, 5)))
    other = np.linalg.norm(matrix - q @ q.T @ matrix)
    assert best <= other


def test_storage_counts():
    result = compress(IMAGE, 8)
    assert result["stored"] == 8 * (2 * SIZE + 1)
    assert result["total"] == SIZE * SIZE
    assert result["ratio"] == pytest.approx(SIZE * SIZE / (8 * (2 * SIZE + 1)), abs=1e-4)


def test_constant_image_has_rank_one():
    result = compress(encode(np.full((SIZE, SIZE), 200)), 3)
    assert result["rank"] == 1
    assert result["error"] == pytest.approx(0, abs=1e-9)


def test_black_image_does_not_break():
    result = compress(encode(np.zeros((SIZE, SIZE))), 4)
    assert result["rank"] == 0
    assert result["error"] == 0


def test_output_images_have_expected_size():
    result = compress(IMAGE, 10)
    assert decode(result["original"]).shape == (SIZE, SIZE)
    assert decode(result["compressed"]).shape == (SIZE, SIZE)


def test_full_rank_output_equals_original():
    result = compress(IMAGE, SIZE)
    assert np.abs(decode(result["compressed"]).astype(int) - decode(result["original"])).max() <= 1


def test_decomposition_is_cached():
    _cache.clear()
    first = decompose(IMAGE)
    second = decompose(IMAGE)
    assert first is second
    assert len(_cache) == 1


def test_cache_is_bounded():
    _cache.clear()
    for seed in range(40):
        decompose(encode(sample_image(seed)))
    assert len(_cache) == 32


def test_endpoint(api):
    response = api.post("/api/svd/compress/", {"image": IMAGE, "k": 12}, format="json")
    assert response.status_code == 200
    body = response.json()
    assert body["k"] == 12
    assert body["compressed"].startswith("data:image/png;base64,")


def test_endpoint_reports_invalid_image(api):
    response = api.post("/api/svd/compress/", {"image": "abc", "k": 4}, format="json")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "invalid_image"


@pytest.mark.parametrize("body", [{"image": IMAGE, "k": 0}, {"image": IMAGE, "k": 97}, {"k": 5}])
def test_endpoint_rejects_invalid_parameters(api, body):
    response = api.post("/api/svd/compress/", body, format="json")
    assert response.status_code == 400
