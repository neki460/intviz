from itertools import product


def half_adder(a, b):
    return a ^ b, a & b             # (сумма, перенос)


def f(A, B, C):
    return (A and B) or C           # SQL-фильтр


print(" A B C | F")
for A, B, C in product((0, 1), repeat=3):
    print(f" {A} {B} {C} | {int(f(A, B, C))}")
print(half_adder(1, 1))             # (0, 1): 1 + 1 = 10₂
