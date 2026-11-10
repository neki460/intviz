// Запросы к серверу. Ошибки приходят в формате {"error": {"code", "message"}}.
export class ApiError extends Error {
  constructor(code, message, status = 0) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function api(path, body) {
  const options =
    body === undefined
      ? { method: "GET" }
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  let response;
  try {
    response = await fetch(`/api/${path}`, options);
  } catch {
    throw new ApiError("network", "Сервер недоступен. Проверьте подключение.");
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new ApiError("bad_response", "Сервер вернул некорректный ответ.", response.status);
  }
  if (!response.ok) {
    const error = data.error ?? {};
    throw new ApiError(error.code ?? "error", error.message ?? "Ошибка запроса.", response.status);
  }
  return data;
}
