// Общая логика всех страниц: формулы в тексте, карточка кода с копированием.

function renderMath() {
  if (!window.renderMathInElement) {
    return;
  }
  document.querySelectorAll("[data-math]").forEach((element) => {
    window.renderMathInElement(element, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "$", right: "$", display: false },
      ],
      throwOnError: false,
    });
  });
}

async function loadCode() {
  const card = document.querySelector("[data-code]");
  if (!card) {
    return;
  }
  const body = card.querySelector("code");
  const button = card.querySelector("button");
  try {
    const response = await fetch(card.dataset.code);
    if (!response.ok) {
      throw new Error(String(response.status));
    }
    body.textContent = (await response.text()).trimEnd();
  } catch {
    body.textContent = "Не удалось загрузить пример кода.";
    button.disabled = true;
    return;
  }
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(body.textContent);
      button.textContent = "Скопировано";
    } catch {
      button.textContent = "Выделите и нажмите Ctrl+C";
    }
    window.setTimeout(() => {
      button.textContent = "Копировать";
    }, 1800);
  });
}

renderMath();
loadCode();
