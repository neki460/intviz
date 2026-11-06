import numpy as np

rng = np.random.default_rng(3)
cpu = rng.normal(size=160)
ram = 0.8 * cpu + 0.6 * rng.normal(size=160)   # признаки коррелируют
X = np.column_stack([cpu, ram])
X = X - X.mean(axis=0)                          # центрирование
cov = np.cov(X, rowvar=False)                   # матрица ковариаций 2×2
vals, vecs = np.linalg.eigh(cov)                # по возрастанию λ
pc1 = vecs[:, -1]                               # главная компонента
z = X @ pc1                                     # 2 признака -> 1
print("объяснено:", vals[-1] / vals.sum())
