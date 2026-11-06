import numpy as np

N, K = 256, 6
t = np.arange(N) / N
x = 0.6 * np.sin(2 * np.pi * 5 * t) + 0.3 * np.sin(2 * np.pi * 12 * t + 1)
X = np.fft.rfft(x)                         # спектр (N/2 + 1 частот)
keep = np.argsort(np.abs(X))[-K:]          # K самых сильных
Xc = np.zeros_like(X)
Xc[keep] = X[keep]
x_hat = np.fft.irfft(Xc, n=N)              # восстановление
err = np.sqrt(np.mean((x - x_hat) ** 2) / np.mean(x ** 2))
print(f"сжатие ×{N / (3 * K):.1f}, ошибка {err:.1%}")
