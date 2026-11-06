import base64
import io

import numpy as np
import pytest
from PIL import Image

from apps.convolution.services import KERNELS, convolve, decode_image, encode_png, samples
from apps.core.errors import ApiError

KERNELS_BY_ID = {item["id"]: item for item in KERNELS}


def png(pixels: np.ndarray) -> str:
    return encode_png(np.asarray(pixels, dtype=np.uint8))


def decode(data_url: str) -> np.ndarray:
    raw = base64.b64decode(data_url.split(",", 1)[1])
    return np.asarray(Image.open(io.BytesIO(raw)).convert("L"))


@pytest.fixture
def random_image():
    return np.random.default_rng(1).integers(0, 256, size=(32, 40), dtype=np.uint8)


def test_identity_kernel_keeps_image(random_image):
    _, shown = convolve(random_image, KERNELS_BY_ID["identity"]["kernel"], 1, "clip")
    np.testing.assert_array_equal(shown, random_image)


@pytest.mark.parametrize("kernel_id", ["box_blur", "gaussian_blur"])
def test_blur_keeps_constant_image(kernel_id):
    image = np.full((16, 16), 120, dtype=np.uint8)
    item = KERNELS_BY_ID[kernel_id]
    _, shown = convolve(image, item["kernel"], item["divisor"], item["postprocess"])
    np.testing.assert_array_equal(shown, image)


@pytest.mark.parametrize("kernel_id", ["laplacian", "sobel_x", "sobel_y"])
def test_edge_kernels_give_zero_on_constant_image(kernel_id):
    image = np.full((16, 16), 200, dtype=np.uint8)
    item = KERNELS_BY_ID[kernel_id]
    raw, _ = convolve(image, item["kernel"], item["divisor"], item["postprocess"])
    np.testing.assert_allclose(raw, 0, atol=1e-9)


def test_sobel_x_responds_to_vertical_edge():
    image = np.zeros((10, 10), dtype=np.uint8)
    image[:, 5:] = 255
    raw, _ = convolve(image, KERNELS_BY_ID["sobel_x"]["kernel"], 1, "abs")
    assert np.abs(raw[:, 4:6]).max() > 500
    assert np.abs(raw[:, :3]).max() == 0


def test_sobel_y_ignores_vertical_edge():
    image = np.zeros((10, 10), dtype=np.uint8)
    image[:, 5:] = 255
    raw, _ = convolve(image, KERNELS_BY_ID["sobel_y"]["kernel"], 1, "abs")
    np.testing.assert_allclose(raw, 0, atol=1e-9)


def test_center_pixel_matches_manual_sum(random_image):
    kernel = np.array([[1, 2, 3], [4, 5, 6], [7, 8, 9]], dtype=float)
    raw, _ = convolve(random_image, kernel, 1, "clip")
    window = random_image[9:12, 9:12].astype(float)
    assert raw[10, 10] == pytest.approx(np.sum(window * kernel[::-1, ::-1]))


def test_divisor_scales_result(random_image):
    kernel = KERNELS_BY_ID["box_blur"]["kernel"]
    raw_nine, _ = convolve(random_image, kernel, 9, "clip")
    raw_one, _ = convolve(random_image, kernel, 1, "clip")
    np.testing.assert_allclose(raw_one, raw_nine * 9)


def test_postprocess_normalize_uses_full_range(random_image):
    _, shown = convolve(random_image, KERNELS_BY_ID["laplacian"]["kernel"], 1, "normalize")
    assert shown.min() == 0
    assert shown.max() == 255


def test_postprocess_clip_limits_range(random_image):
    _, shown = convolve(random_image, [[0, 0, 0], [0, 3, 0], [0, 0, 0]], 1, "clip")
    assert shown.max() <= 255


def test_unknown_postprocess_is_rejected(random_image):
    with pytest.raises(ApiError):
        convolve(random_image, KERNELS_BY_ID["identity"]["kernel"], 1, "invert")


def test_png_round_trip(random_image):
    np.testing.assert_array_equal(decode_image(png(random_image)), random_image)


def test_large_image_is_reduced_to_256():
    image = np.zeros((600, 300), dtype=np.uint8)
    assert max(decode_image(png(image)).shape) == 256


def test_color_image_is_converted_to_grayscale():
    buffer = io.BytesIO()
    Image.new("RGB", (8, 8), (255, 0, 0)).save(buffer, format="PNG")
    encoded = base64.b64encode(buffer.getvalue()).decode()
    assert decode_image(encoded).shape == (8, 8)


@pytest.mark.parametrize("data", ["not base64!", base64.b64encode(b"plain text").decode()])
def test_invalid_image_is_rejected(data):
    with pytest.raises(ApiError) as error:
        decode_image(data)
    assert error.value.error_code == "invalid_image"


def test_samples_are_256_square_png():
    items = samples()
    assert len(items) == 4
    for item in items:
        assert decode_image(item["image"]).shape == (256, 256)


def test_presets_endpoint(api):
    response = api.get("/api/convolution/presets/")
    assert response.status_code == 200
    body = response.json()
    assert len(body["kernels"]) == len(KERNELS)
    assert len(body["samples"]) == 4


def test_apply_endpoint(api, random_image):
    body = {"image": png(random_image), "kernel": KERNELS_BY_ID["identity"]["kernel"]}
    response = api.post("/api/convolution/apply/", body, format="json")
    assert response.status_code == 200
    data = response.json()
    assert (data["width"], data["height"]) == (40, 32)
    np.testing.assert_array_equal(decode(data["image"]), random_image)


@pytest.mark.parametrize(
    "changes",
    [
        {"kernel": [[1, 1], [1, 1]]},
        {"kernel": [[1000, 0, 0], [0, 0, 0], [0, 0, 0]]},
        {"divisor": 0},
        {"postprocess": "invert"},
        {"image": "####"},
    ],
)
def test_apply_endpoint_rejects_invalid_input(api, random_image, changes):
    body = {"image": png(random_image), "kernel": KERNELS_BY_ID["identity"]["kernel"], **changes}
    response = api.post("/api/convolution/apply/", body, format="json")
    assert response.status_code == 400
