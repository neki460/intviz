export class ApiError extends Error {
  readonly code: string;
  readonly details: unknown;

  constructor(message: string, code: string, details?: unknown) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

interface ErrorBody {
  error?: { code?: string; message?: string; details?: unknown };
}

export async function request<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response;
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
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const payload = (data as ErrorBody | null)?.error;
    if (payload?.message) {
      throw new ApiError(payload.message, payload.code ?? "http_error", payload.details);
    }
    throw new ApiError(fallbackMessage(response.status), "http_error");
  }
  if (data === null) {
    throw new ApiError("Сервер вернул ответ не в формате JSON. Проверьте настройку прокси /api.", "bad_response");
  }
  return data as T;
}

function fallbackMessage(status: number): string {
  if (status === 400) {
    return "Сервер отклонил запрос (400). Проверьте, что запросы к /api проходят через Nginx или прокси Vite.";
  }
  if (status === 404) {
    return "Адрес API не найден (404). Проверьте, что сервер обновлён до текущей версии.";
  }
  if (status === 502 || status === 503 || status === 504) {
    return `Сервер расчётов недоступен (${status}). Проверьте, что контейнер backend запущен.`;
  }
  return `Ошибка сервера (${status}).`;
}

export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  return "Неизвестная ошибка.";
}
