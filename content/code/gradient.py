import numpy as np

k, lr, epochs = 8, 0.12, 60
w = np.array([-2.6, 1.8])          # стартовые веса


def loss(w):
    return 0.5 * (w[0] ** 2 + k * w[1] ** 2)


def grad(w):
    return np.array([w[0], k * w[1]])


for epoch in range(epochs):
    w = w - lr * grad(w)            # шаг против градиента
    if loss(w) < 1e-4:
        print(f"сошлось, шагов: {epoch + 1}")
        break
print("L =", loss(w), "граница устойчивости: lr <", 2 / k)
