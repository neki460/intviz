// Точка входа: каркас страницы и роутинг по hash (#/, #/about, #/m/<модуль>).
import footerHtml from "../shared/footer.html?raw";
import headerHtml from "../shared/header.html?raw";
import { escapeHtml } from "../shared/dom.js";
import { markdownToHtml, splitSections } from "../shared/markdown.js";
import aboutHtml from "./about.html?raw";
import catalogHtml from "./catalog.html?raw";
import notFoundHtml from "./404.html?raw";
import { MODULES, byId } from "./modules.js";

const view = document.getElementById("view");
document.getElementById("app-header").innerHTML = headerHtml;
document.getElementById("app-footer").innerHTML = footerHtml;

let cleanup = null;
let navigation = 0;

function setActive(route) {
  for (const link of document.querySelectorAll(".nav a")) {
    link.classList.toggle("active", link.dataset.route === route);
  }
}

function renderCatalog() {
  view.innerHTML = catalogHtml;
  const grid = view.querySelector(".catalog__grid");
  grid.innerHTML = MODULES.map(
    (m, i) => `
    <a class="module-card" href="#/m/${m.id}">
      <span class="module-card__section">Модуль ${String(i + 1).padStart(2, "0")} · ${escapeHtml(m.section)}</span>
      <h2>${escapeHtml(m.title)}</h2>
      <p class="module-card__concept">${escapeHtml(m.concept)}</p>
      <p class="module-card__it">${escapeHtml(m.it)}</p>
      <span class="module-card__engine">Расчёт: ${escapeHtml(m.engine)}</span>
    </a>`,
  ).join("");
  document.title = "ИнтВиз — каталог модулей";
  setActive("catalog");
}

function renderTexts(section, text, code) {
  const parts = splitSections(text);
  const theory = section.querySelector(".text-block:not(.text-block--it)");
  const it = section.querySelector(".text-block--it");
  const itText = parts["IT-контекст"] ?? parts["Где это применяется в IT"] ?? "";
  theory.innerHTML = `<h2>Теория</h2>${markdownToHtml(parts["Теория"] ?? "")}`;
  it.innerHTML =
    `<h2>IT-контекст</h2>${markdownToHtml(itText)}` +
    `<h3>Пример на Python</h3><pre class="mono-note"><code>${escapeHtml(code.trim())}</code></pre>`;
}

function renderPager(section, index) {
  const pager = section.querySelector(".module-pager");
  const prev = MODULES[index - 1];
  const next = MODULES[index + 1];
  pager.innerHTML =
    (prev ? `<a href="#/m/${prev.id}">← ${escapeHtml(prev.title)}</a>` : `<a href="#/">← Каталог</a>`) +
    (next ? `<a href="#/m/${next.id}">${escapeHtml(next.title)} →</a>` : `<a href="#/">Каталог →</a>`);
}

async function renderModule(module, ticket) {
  view.innerHTML = '<section class="page"><p class="hint">Загрузка модуля…</p></section>';
  const [html, panel, text, code] = await Promise.all([
    module.html(),
    module.panel(),
    module.text(),
    module.code(),
  ]);
  if (ticket !== navigation) return;
  view.innerHTML = html.default;
  const section = view.querySelector("section.page");
  const index = MODULES.indexOf(module);
  section.querySelector(".module__eyebrow").textContent = `Модуль ${String(index + 1).padStart(2, "0")}`;
  renderTexts(section, text.default, code.default);
  renderPager(section, index);
  document.title = `${module.title} — ИнтВиз`;
  setActive(module.id);
  cleanup = panel.mount(section) ?? null;
}

async function route() {
  navigation += 1;
  const ticket = navigation;
  if (typeof cleanup === "function") cleanup();
  cleanup = null;
  const hash = location.hash.replace(/^#/, "") || "/";
  const match = hash.match(/^\/m\/([a-z]+)$/);
  try {
    if (hash === "/") renderCatalog();
    else if (hash === "/about") {
      view.innerHTML = aboutHtml;
      document.title = "О проекте — ИнтВиз";
      setActive("about");
    } else if (match && byId(match[1])) await renderModule(byId(match[1]), ticket);
    else {
      view.innerHTML = notFoundHtml;
      document.title = "Страница не найдена — ИнтВиз";
      setActive(null);
    }
  } catch (error) {
    console.error(error);
    view.innerHTML = `<section class="page"><p class="error">Не удалось загрузить страницу: ${escapeHtml(error.message)}</p></section>`;
  }
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", route);
route();
