import random
import time


def bubble_sort(a):              # O(n²)
    a = a[:]
    for i in range(len(a)):
        for j in range(len(a) - 1 - i):
            if a[j] > a[j + 1]:
                a[j], a[j + 1] = a[j + 1], a[j]
    return a


for n in (500, 1000, 2000):
    data = [random.random() for _ in range(n)]
    t = time.perf_counter()
    bubble_sort(data)
    t1 = time.perf_counter() - t
    t = time.perf_counter()
    sorted(data)
    t2 = time.perf_counter() - t
    print(f"n={n}: пузырёк {t1:.3f} с, sorted() {t2:.5f} с")
