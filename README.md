# ИнтВиз

Интерактивный визуализатор математических концепций с IT-контекстом. Веб-приложение из трёх модулей. Каждый модуль собран по одной схеме: формула, интерактивная сцена с метриками, теория, применение в IT и пример кода на Python. Клиент написан на HTML, CSS и JavaScript без фреймворков и сборки. Расчёты выполняет сервер на Django: NumPy и SciPy, разбор формул — SymPy.

| Модуль | Раздел | Концепция | IT-контекст |
| --- | --- | --- | --- |
| Линейные преобразования | Линейная алгебра | Матрица 2×2, определитель, собственные векторы | Компьютерная графика: поворот, масштаб, сдвиг |
| Градиентный спуск | Математический анализ | Градиент, шаг обучения, условие η < 2/k | Обучение моделей машинного обучения |
| Свёртка изображений | Математический анализ | Дискретная свёртка с ядром 3×3 | Фильтры изображений, свёрточные нейросети |

В модуле «Градиентный спуск» можно ввести собственную функцию обычным текстом, например `x^2 + 3*y^2`.

## Структура репозитория

```
intviz/
├── backend/
│   ├── config/
│   ├── apps/
│   │   ├── core/
│   │   ├── linear/
│   │   ├── gradient/
│   │   └── convolution/
│   ├── Dockerfile
│   ├── pyproject.toml
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/
│   ├── public/
│   │   ├── css/
│   │   ├── js/
│   │   │   ├── core/
│   │   │   └── modules/
│   │   ├── code/
│   │   └── vendor/katex/
│   └── Dockerfile
├── deploy/
│   ├── hestia/
│   ├── nginx.conf
│   └── Caddyfile
├── docs/
├── docker-compose.yml
├── .drone.yml
└── README.md
```

- `backend/apps/core/` — общий код сервера: формат ошибок, безопасный разбор формул, проверка здоровья.
- `backend/apps/<модуль>/` — расчёт (`services.py`), API (`views.py`) и тесты (`tests/`).
- `frontend/public/<модуль>.html` — страница модуля: разметка сцены и панели, теория, блок «Где это применяется в IT».
- `frontend/public/js/modules/<модуль>.js` — поведение модуля; `frontend/public/js/core/` — общий код: запросы к API, холсты, элементы управления.
- `frontend/public/code/<модуль>.py` — пример кода на Python для карточки «Код на Python».
- `frontend/public/vendor/katex/` — библиотека KaTeX для формул, подключается без сборки.

## Запуск в Docker

Требуется Docker с Compose v2.

```bash
cp .env.example .env    # задать DJANGO_SECRET_KEY
docker compose up --build -d
```

Приложение откроется на `http://localhost:8080`. Контейнер `backend` (Django и Gunicorn) выполняет расчёты, контейнер `web` (Nginx) отдаёт клиентскую часть и проксирует запросы `/api/` на сервер.

| Переменная | Назначение | По умолчанию |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | Секретный ключ Django | обязательна |
| `DJANGO_ALLOWED_HOSTS` | Дополнительные адреса для прямых запросов к Django, через запятую. Запросы через Nginx проходят с заголовком `Host: backend` и разрешены всегда | пусто |
| `GUNICORN_WORKERS` | Число рабочих процессов сервера | `3` |
| `WEB_PORT` | Порт веб-интерфейса на хосте при локальном запуске | `8080` |
| `DOMAIN` | Домен для публикации с HTTPS | — |
| `ACME_EMAIL` | Почта для уведомлений Let's Encrypt | — |

## Публикация на домене

На сервере нужны Docker с Compose v2.24 или новее. A-запись домена должна указывать на IP сервера. Nginx в контейнере `web` ограничивает частоту запросов к API: 20 в секунду с одного адреса, всплески до 40.

### За панелью Hestia

Используется на рабочем сервере и в конвейере Drone CI. HTTPS принимает Nginx панели Hestia, контейнер `web` доступен только на `127.0.0.1:8081`.

```bash
cp .env.example .env    # DJANGO_SECRET_KEY
docker compose -f docker-compose.yml -f docker-compose.hestia.yml up -d --build
```

Шаблон домена лежит в `deploy/hestia/`: он проксирует запросы в контейнер `web`, добавляет заголовки безопасности и передаёт webhook GitHub с адреса `/ci/hook` в Drone CI. Установка шаблона и домена выполняется от root:

```bash
install -m 644 deploy/hestia/intviz.tpl deploy/hestia/intviz.stpl /usr/local/hestia/data/templates/web/nginx/php-fpm/
v-add-web-domain <пользователь> <домен> <внешний IP>
v-change-web-domain-tpl <пользователь> <домен> intviz
v-add-letsencrypt-domain <пользователь> <домен>
v-add-web-domain-ssl-force <пользователь> <домен>
```

Внешний IP указывается явно: без него Hestia назначает домену первый адрес из `v-list-sys-ips`, которым может оказаться адрес VPN или сети Docker. IP существующего домена меняется командой `v-change-web-domain-ip <пользователь> <домен> <внешний IP>`.

После изменения шаблона конфигурация доменов пересобирается командой `v-rebuild-web-domains <пользователь>`.

### Через Caddy

Требуются свободные порты 80 и 443.

```bash
cp .env.example .env    # DJANGO_SECRET_KEY, DOMAIN, ACME_EMAIL
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d --build
```

Снаружи доступен только Caddy (`deploy/Caddyfile`): он получает сертификат Let's Encrypt, перенаправляет HTTP на HTTPS и передаёт запросы в Nginx.

## Локальная разработка

Сервер (Python 3.12 или новее):

```bash
cd backend
python -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
python manage.py runserver 8000
```

Команда `runserver` по умолчанию включает режим разработки. В этом режиме Django отдаёт и клиент из `frontend/public`, поэтому приложение целиком открывается на `http://localhost:8000`; после правки HTML, CSS или JS достаточно обновить страницу. Настройки читаются также из файла `.env` в корне репозитория или в каталоге `backend`; переменные окружения имеют приоритет.

## Проверки

```bash
cd backend && ruff check . && ruff format --check . && pytest
for f in $(find frontend/public/js -name '*.js'); do cp "$f" /tmp/check.mjs && node --check /tmp/check.mjs; done
```

Те же проверки выполняет конвейер Drone CI (`.drone.yml`) на каждый push и pull request. При push в `main` конвейер упаковывает текущий коммит (`git archive`), копирует архив на сервер в `/home/admin/intviz`, обновляет исходники, заменяет каталог `frontend/public` целиком из архива и пересобирает контейнеры командой `docker compose -f docker-compose.yml -f docker-compose.hestia.yml up -d --build`. Шаг развёртывания ждёт, пока сервер пройдёт проверку здоровья; при ошибке конвейер завершается неуспешно. Файл `.env` на сервере конвейер не трогает.

Секреты репозитория в Drone: `deploy_host`, `deploy_user`, `deploy_key`. Пользователь `deploy_user` должен входить в группу `docker`, а открытая часть ключа `deploy_key` — лежать в его `~/.ssh/authorized_keys`.

## API

Все ответы в формате JSON. Ошибка возвращается с кодом 400 и телом `{"error": {"code": "...", "message": "..."}}`.

| Метод | Путь | Назначение |
| --- | --- | --- |
| GET | `/api/health/` | Проверка работоспособности |
| POST | `/api/formulas/parse/` | Проверка формулы, LaTeX и символьный градиент |
| GET | `/api/linear/presets/` | Готовые матрицы 2×2 |
| POST | `/api/linear/analyze/` | Определитель, след, собственные значения и векторы, тип преобразования |
| GET | `/api/gradient/presets/` | Функции для градиентного спуска |
| POST | `/api/gradient/descent/` | Траектория спуска и сетка значений функции |
| GET | `/api/convolution/presets/` | Ядра и примеры изображений |
| POST | `/api/convolution/apply/` | Свёртка изображения с ядром 3×3 |

## Безопасность ввода формул

Формула проходит три проверки, прежде чем попасть в SymPy: длина не более 100 символов и допустимый алфавит; белый список имён (`sin`, `cos`, `tan`, `exp`, `log`, `ln`, `sqrt`, `abs`, `pi`, `e` и переменные модуля); разбор в отдельном процессе с ограничением времени 1 секунда. Показатель степени ограничен по модулю числом 100. Тесты в `backend/apps/core/tests/test_formulas.py` проверяют, в том числе, попытки выполнить код.

## Добавление модуля

Порядок описан в [docs/module-template.md](docs/module-template.md).
