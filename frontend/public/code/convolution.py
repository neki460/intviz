import numpy as np
from scipy import ndimage

image = np.zeros((8, 8))
image[2:6, 2:6] = 255                      # светлый квадрат на тёмном фоне
blur = np.ones((3, 3)) / 9                 # размытие: среднее по окрестности
sobel_x = np.array([[-1, 0, 1],
                    [-2, 0, 2],
                    [-1, 0, 1]])           # вертикальные границы

blurred = ndimage.convolve(image, blur, mode="reflect")
edges = np.abs(ndimage.convolve(image, sobel_x, mode="reflect"))
print(blurred.round().astype(int))
print("отклик на границах:", edges.max(), "внутри квадрата:", edges[3, 3])
