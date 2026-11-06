import numpy as np
from PIL import Image                      # pip install pillow

A = np.asarray(Image.open("photo.jpg").convert("L"), dtype=float) / 255
U, S, Vt = np.linalg.svd(A, full_matrices=False)
k = 8
A_k = U[:, :k] @ np.diag(S[:k]) @ Vt[:k, :]   # сумма k слоёв
m, n = A.shape
print("сжатие ×", m * n / (k * (m + n + 1)))
print("ошибка", np.sqrt((S[k:] ** 2).sum() / (S ** 2).sum()))
Image.fromarray((A_k.clip(0, 1) * 255).astype("uint8")).save("photo_k8.png")
