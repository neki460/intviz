import { useState } from "react";
import { Link } from "react-router-dom";

import { MODULES, SECTIONS, type Section } from "./modules";

export function Catalog() {
  const [section, setSection] = useState<Section | null>(null);
  const visible = section ? MODULES.filter((module) => module.section === section) : MODULES;

  return (
    <section>
      <h1 className="catalog__title">Математика, которая работает в IT</h1>
      <p className="catalog__lead">
        {MODULES.length} модулей по семи разделам математики и информатики. Каждый собран по одной схеме: формула,
        интерактивная сцена, применение в IT и код на Python. Тяжёлые расчёты выполняет сервер на Django и NumPy,
        анимации и простая логика работают прямо в браузере.
      </p>
      <div className="chips catalog__filters" role="group" aria-label="Разделы">
        <button
          type="button"
          className={`button${section === null ? " button--active" : ""}`}
          aria-pressed={section === null}
          onClick={() => setSection(null)}
        >
          Все разделы
        </button>
        {SECTIONS.map((item) => (
          <button
            key={item}
            type="button"
            className={`button${section === item ? " button--active" : ""}`}
            aria-pressed={section === item}
            onClick={() => setSection(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <div className="catalog__grid">
        {visible.map((module) => (
          <Link key={module.path} to={`/${module.path}`} className="module-card">
            <span className="module-card__section">{module.section}</span>
            <h2>{module.title}</h2>
            <span className="module-card__concept">{module.concept}</span>
            <span className="module-card__it">
              {module.it}
              <span className="module-card__engine">{module.server ? "сервер" : "браузер"}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
