import numpy as np

rng = np.random.default_rng()
for n in (100, 10_000, 1_000_000):
    x, y = rng.random(n), rng.random(n)
    inside = np.count_nonzero(x * x + y * y <= 1)
    est = 4 * inside / n
    sigma = 4 * np.sqrt(np.pi / 4 * (1 - np.pi / 4) / n)
    print(f"N={n:>9}: π ≈ {est:.5f}, ожидаемая погрешность ±{sigma:.5f}")
