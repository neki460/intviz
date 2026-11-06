import numpy as np


def rot_y(deg):
    a = np.radians(deg)
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, 0, s, 0],
                     [0, 1, 0, 0],
                     [-s, 0, c, 0],
                     [0, 0, 0, 1]])


def translate(tx, ty, tz):
    T = np.eye(4)
    T[:3, 3] = [tx, ty, tz]
    return T


# вершины куба в однородных координатах: столбцы (x, y, z, 1)
cube = np.array([[x, y, z, 1] for x in (-1, 1)
                 for y in (-1, 1) for z in (-1, 1)]).T
M = translate(1, 0.5, 0) @ rot_y(30)   # сначала поворот, потом сдвиг
moved = M @ cube
moved = moved[:3] / moved[3]           # деление на w
print("det =", np.linalg.det(M[:3, :3]))
print("T·R == R·T:", np.allclose(M, rot_y(30) @ translate(1, 0.5, 0)))
