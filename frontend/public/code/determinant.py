from itertools import permutations
from math import prod


def determinant(matrix):
    n = len(matrix)
    total = 0
    for columns in permutations(range(n)):
        inversions = sum(
            columns[i] > columns[j] for i in range(n) for j in range(i + 1, n)
        )
        term = prod(matrix[row][col] for row, col in enumerate(columns))
        total += (-1) ** inversions * term
    return total


print(determinant([[3, 2], [1, 4]]))  # 10
print(determinant([[2, 1, 3], [0, 4, 1], [1, 2, 2]]))  # 1


def multiply(a, b):
    """Каждый элемент результата — скалярное произведение строки и столбца."""
    return [
        [
            sum(x * y for x, y in zip(row, col, strict=True))
            for col in zip(*b, strict=True)
        ]
        for row in a
    ]


print(multiply([[1, 2], [3, 4]], [[2, 0], [1, 3]]))  # [[4, 6], [10, 12]]
