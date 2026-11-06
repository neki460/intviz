def build_table(keys, m):
    table = [[] for _ in range(m)]
    for k in keys:
        table[k % m].append(k)       # h(k) = k mod m, метод цепочек
    return table


orders = list(range(100, 300, 10))   # 20 ID с шагом 10
for m in (10, 11):
    t = build_table(orders, m)
    longest = max(len(b) for b in t)
    print(f"m={m}: длиннейшая цепочка {longest}")
# m=10 -> 20 (всё в одной корзине), m=11 -> 2
