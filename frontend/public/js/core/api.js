export class ApiError extends Error {
  constructor(message, code, details) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

function fallbackMessage(status) {
  if (status === 400) {
    return "Сервер отклонил запрос (400). Проверьте, что запросы к /api проходят через Nginx.";
  }
  if (status === 404) {
    return "Адрес API не найден (404). Проверьте, что сервер обновлён до текущей версии.";
  }
  if (status === 502 || status === 503 || status === 504) {
    return `Сервер расчётов недоступен (${status}). Проверьте, что контейнер backend запущен.`;
  }
  return `Ошибка сервера (${status}).`;
}

/** Запрос к API: GET без тела, POST с JSON-телом. Ошибки приводятся к ApiError с текстом для пользователя. */
export async function request(path, body, signal) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError("Сервер недоступен. Проверьте, что API запущен.", "network");
  }
  if (response.status === 429) {
    throw new ApiError("Слишком много запросов. Подождите пару секунд.", "rate_limited");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const payload = data?.error;
    if (payload?.message) {
      throw new ApiError(payload.message, payload.code ?? "http_error", payload.details);
    }
    throw new ApiError(fallbackMessage(response.status), "http_error");
  }
  if (data === null) {
    throw new ApiError("Сервер вернул ответ не в формате JSON. Проверьте настройку прокси /api.", "bad_response");
  }
  return data;
}

export function errorText(error) {
  return error instanceof ApiError ? error.message : "Неизвестная ошибка.";
}

/**
 * Загрузчик с задержкой и отменой: новый ключ отменяет предыдущий запрос,
 * повторный вызов с тем же ключом ничего не делает. Ключ null сбрасывает данные.
 */
export function createLoader({ delay = 30, onStart, onData, onError }) {
  let currentKey;
  let timer = null;
  let controller = null;
  return function load(key, run) {
    if (key === currentKey) {
      return;
    }
    currentKey = key;
    window.clearTimeout(timer);
    controller?.abort();
    if (key === null) {
      onData(null);
      return;
    }
    const own = new AbortController();
    controller = own;
    onStart?.();
    timer = window.setTimeout(() => {
      run(own.signal)
        .then((data) => {
          if (!own.signal.aborted) {
            onData(data);
          }
        })
        .catch((error) => {
          if (error?.name === "AbortError" || own.signal.aborted) {
            return;
          }
          onError(error);
        });
    }, delay);
  };
}
