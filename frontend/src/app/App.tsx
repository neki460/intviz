import { Suspense } from "react";
import { Link, NavLink, Route, Routes } from "react-router-dom";

import { Catalog } from "./Catalog";
import { MODULES } from "./modules";

export function App() {
  return (
    <>
      <header className="app-header">
        <div className="app-header__inner">
          <Link to="/" className="brand">
            <img src="/favicon.svg" alt="" />
            ИнтВиз
          </Link>
          <nav className="nav" aria-label="Модули">
            {MODULES.map((module) => (
              <NavLink key={module.path} to={`/${module.path}`}>
                {module.short}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="page">
        <Suspense fallback={<p className="hint">Загружаю модуль…</p>}>
          <Routes>
            <Route path="/" element={<Catalog />} />
            {MODULES.map(({ path, component: Component }) => (
              <Route key={path} path={`/${path}`} element={<Component />} />
            ))}
            <Route
              path="*"
              element={
                <p>
                  Страница не найдена. <Link to="/">Вернуться к каталогу модулей</Link>
                </p>
              }
            />
          </Routes>
        </Suspense>
      </main>
    </>
  );
}
