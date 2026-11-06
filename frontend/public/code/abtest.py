from math import erf, sqrt

import numpy as np


def z_test(conv_a, conv_b, n):
    pa, pb = conv_a / n, conv_b / n
    p = (conv_a + conv_b) / (2 * n)
    z = (pb - pa) / sqrt(p * (1 - p) * 2 / n)
    p_value = 2 * (1 - 0.5 * (1 + erf(abs(z) / sqrt(2))))
    return z, p_value


rng = np.random.default_rng(11)
n, pA, pB = 1000, 0.05, 0.055
print(z_test(rng.binomial(n, pA), rng.binomial(n, pB), n))
# мощность: доля значимых результатов из 300 повторов
hits = sum(z_test(rng.binomial(n, pA), rng.binomial(n, pB), n)[1] < 0.05
           for _ in range(300))
print("мощность ≈", hits / 300)
