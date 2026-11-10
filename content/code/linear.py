"""Линейное преобразование 2×2: определитель, след, собственные значения."""

import numpy as np

A = np.array([[2.0, 1.0], [1.0, 2.0]])

det = np.linalg.det(A)
trace = np.trace(A)
eigenvalues, eigenvectors = np.linalg.eig(A)
# У симметричной матрицы собственные значения вещественные: убираем нулевую мнимую часть.
eigenvalues, eigenvectors = (
    np.real_if_close(eigenvalues),
    np.real_if_close(eigenvectors),
)

print(f"det A = {det:.3f}  (площадь меняется в {abs(det):.3f} раза)")
print(f"tr A  = {trace:.3f}")
for value, vector in zip(eigenvalues, eigenvectors.T, strict=True):
    print(
        f"λ = {value:.3f}, v = {np.round(vector, 3)}, A·v = {np.round(A @ vector, 3)}"
    )

# Образ единичного квадрата: столбцы матрицы — образы базисных векторов.
square = np.array([[0, 1, 1, 0], [0, 0, 1, 1]])
print("Вершины образа квадрата:\n", A @ square)
