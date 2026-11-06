import { lazy, type ComponentType, type LazyExoticComponent } from "react";

export const SECTIONS = [
  "Математический анализ",
  "Линейная алгебра",
  "Дискретная математика",
  "Теория чисел",
  "Информатика",
  "Алгоритмы",
  "Теория вероятностей",
] as const;

export type Section = (typeof SECTIONS)[number];

export interface ModuleInfo {
  path: string;
  title: string;
  short: string;
  section: Section;
  concept: string;
  it: string;
  server: boolean;
  component: LazyExoticComponent<ComponentType>;
}

export const MODULES: ModuleInfo[] = [
  {
    path: "gradient",
    title: "Градиентный спуск",
    short: "Градиент",
    section: "Математический анализ",
    concept: "Градиент функции, шаг обучения и условие устойчивости η < 2/k",
    it: "Обучение моделей машинного обучения",
    server: true,
    component: lazy(() => import("../modules/gradient/GradientModule")),
  },
  {
    path: "fourier",
    title: "Ряды Фурье и сжатие",
    short: "Фурье",
    section: "Математический анализ",
    concept: "Дискретное преобразование Фурье, восстановление по K гармоникам",
    it: "Сжатие звука и изображений: MP3, JPEG",
    server: false,
    component: lazy(() => import("../modules/fourier/FourierModule")),
  },
  {
    path: "convolution",
    title: "Свёртка изображений",
    short: "Свёртка",
    section: "Математический анализ",
    concept: "Дискретная свёртка с ядром 3×3",
    it: "Фильтры изображений и свёрточные нейросети",
    server: true,
    component: lazy(() => import("../modules/convolution/ConvolutionModule")),
  },
  {
    path: "matrix",
    title: "Матричные преобразования 4×4",
    short: "Матрицы",
    section: "Линейная алгебра",
    concept: "Однородные координаты, определитель, композиция преобразований",
    it: "3D-движки и видеокарты: матрица MVP",
    server: false,
    component: lazy(() => import("../modules/matrix/MatrixModule")),
  },
  {
    path: "pca",
    title: "PCA и собственные векторы",
    short: "PCA",
    section: "Линейная алгебра",
    concept: "Матрица ковариаций, собственные числа и векторы",
    it: "Сжатие признаков и поиск аномалий в метриках",
    server: true,
    component: lazy(() => import("../modules/pca/PcaModule")),
  },
  {
    path: "svd",
    title: "SVD-сжатие изображения",
    short: "SVD",
    section: "Линейная алгебра",
    concept: "Сингулярное разложение и приближение низкого ранга",
    it: "Сжатие, рекомендательные системы, LoRA",
    server: true,
    component: lazy(() => import("../modules/svd/SvdModule")),
  },
  {
    path: "graphs",
    title: "Графы и алгоритм Дейкстры",
    short: "Дейкстра",
    section: "Дискретная математика",
    concept: "Взвешенный граф, кратчайшие пути, релаксация рёбер",
    it: "Маршрутизация в сетях (OSPF)",
    server: true,
    component: lazy(() => import("../modules/graphs/GraphsModule")),
  },
  {
    path: "logic",
    title: "Булева алгебра и схемы",
    short: "Логика",
    section: "Дискретная математика",
    concept: "Таблица истинности, СДНФ, логические элементы",
    it: "Условия в коде, фильтры SQL, сумматоры процессора",
    server: false,
    component: lazy(() => import("../modules/logic/LogicModule")),
  },
  {
    path: "hash",
    title: "Остатки и хеш-таблицы",
    short: "Хеш",
    section: "Теория чисел",
    concept: "Остаток от деления, НОД, простые модули",
    it: "dict, HashMap, индексы баз данных, шардирование",
    server: false,
    component: lazy(() => import("../modules/hash/HashModule")),
  },
  {
    path: "rsa",
    title: "RSA-шифрование",
    short: "RSA",
    section: "Теория чисел",
    concept: "Простые числа, функция Эйлера, расширенный алгоритм Евклида",
    it: "HTTPS, SSH, цифровые подписи",
    server: true,
    component: lazy(() => import("../modules/rsa/RsaModule")),
  },
  {
    path: "bits",
    title: "Системы счисления и биты",
    short: "Биты",
    section: "Информатика",
    concept: "Двоичный код, дополнительный код, переполнение",
    it: "Целые типы в C, Java, numpy; маски и цвета",
    server: false,
    component: lazy(() => import("../modules/bits/BitsModule")),
  },
  {
    path: "complexity",
    title: "Асимптотика алгоритмов",
    short: "Асимптотика",
    section: "Алгоритмы",
    concept: "O-нотация: 1, log n, n, n log n, n², 2ⁿ",
    it: "Оценка сложности кода и выбор алгоритма",
    server: true,
    component: lazy(() => import("../modules/complexity/ComplexityModule")),
  },
  {
    path: "abtest",
    title: "Вероятность и A/B-тесты",
    short: "A/B-тест",
    section: "Теория вероятностей",
    concept: "z-тест для долей, p-value, мощность теста",
    it: "Продуктовая аналитика и эксперименты",
    server: true,
    component: lazy(() => import("../modules/abtest/AbTestModule")),
  },
  {
    path: "montecarlo",
    title: "Метод Монте-Карло",
    short: "Монте-Карло",
    section: "Теория вероятностей",
    concept: "Оценка π случайными точками, погрешность 1/√N",
    it: "Рендеринг, финансовые риски, MCTS",
    server: false,
    component: lazy(() => import("../modules/montecarlo/MonteCarloModule")),
  },
];
