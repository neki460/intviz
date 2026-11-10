"""Свёртка полутонового изображения с ядром 3×3 через SciPy."""

import numpy as np
from scipy import ndimage

image = np.zeros((8, 8))
image[2:6, 2:6] = 255  # светлый квадрат на тёмном фоне

kernels = {
    "размытие": np.full((3, 3), 1 / 9),
    "лапласиан": np.array([[0, 1, 0], [1, -4, 1], [0, 1, 0]]),
    "собель по x": np.array([[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]]),
}

for name, kernel in kernels.items():
    result = ndimage.convolve(image, kernel, mode="reflect")
    shown = np.clip(np.abs(result), 0, 255).astype(int)
    print(f"{name} (сумма весов {kernel.sum():g}):\n{shown}\n")
