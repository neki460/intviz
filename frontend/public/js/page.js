// Общая логика всех страниц: формулы в тексте, карточка кода с копированием, фильтр каталога.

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

function bindCatalogFilter() {
  const filters = document.querySelector("[data-filters]");
  if (!filters) {
    return;
  }
  const cards = document.querySelectorAll("[data-section]");
  filters.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) {
      return;
    }
    const section = button.dataset.filter;
    filters.querySelectorAll("button").forEach((item) => {
      const active = item === button;
      item.classList.toggle("button--active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    cards.forEach((card) => {
      card.hidden = section !== "all" && card.dataset.section !== section;
    });
  });
}

renderMath();
loadCode();
bindCatalogFilter();
