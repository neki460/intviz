from fractions import Fraction


matrix = [[Fraction(x) for x in row] for row in [[1, 1, 3], [2, -1, 0]]]

# Исключаем x из второго уравнения.
matrix[1] = [b - 2 * a for a, b in zip(matrix[0], matrix[1])]
# Делаем коэффициент при y равным единице.
matrix[1] = [value / -3 for value in matrix[1]]
# Исключаем y из первого уравнения.
matrix[0] = [a - b for a, b in zip(matrix[0], matrix[1])]
print("x =", matrix[0][-1], "y =", matrix[1][-1])  # x = 1 y = 2
