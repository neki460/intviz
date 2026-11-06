p, q, e = 61, 53, 17
n, phi = p * q, (p - 1) * (q - 1)      # 3233, 3120
d = pow(e, -1, phi)                    # 2753: обратный по модулю (Python 3.8+)
msg = "МИРЭА"
cipher = [pow(ord(ch), e, n) for ch in msg]          # шифрование
plain = "".join(chr(pow(c, d, n)) for c in cipher)   # расшифровка
print(cipher, plain)
# взлом: найти делитель n перебором
f = next(i for i in range(2, n) if n % i == 0)
print("n =", f, "*", n // f)
