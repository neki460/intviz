import numpy as np

x = np.array([127], dtype=np.int8)
print(x + 1)                    # [-128]: переполнение int8
v = 0b1011_0010
print(v, hex(v), oct(v))        # 178 0xb2 0o262
print((v << 1) & 0xFF, v >> 1)  # сдвиги: ×2 и //2
print(~v & 0xFF)                # NOT в пределах 8 бит


def to_signed(u, bits=8):       # дополнительный код
    return u - (1 << bits) if u >> (bits - 1) else u


print(to_signed(0xB2))          # -78
