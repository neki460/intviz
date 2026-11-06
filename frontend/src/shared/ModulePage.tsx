import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { MODULES } from "../app/modules";
import { CodeCard, Metrics, type MetricItem } from "./controls";
import { Markdown } from "./Markdown";

const IT_HEADING = "## Где это применяется в IT";

interface ModulePageProps {
  path: string;
  title: string;
  subtitle: string;
  content: string;
  code: string;
  formula?: ReactNode;
  scene: ReactNode;
  metrics?: MetricItem[];
  panel: ReactNode;
}

/** Общий шаблон модуля: сцена с метриками, панель параметров, теория, применение в IT и код. */
export function ModulePage({ path, title, subtitle, content, code, formula, scene, metrics, panel }: ModulePageProps) {
  const [theory, practice = ""] = content.split(IT_HEADING);
  const index = MODULES.findIndex((module) => module.path === path);
  const info = MODULES[index];
  const previous = index > 0 ? MODULES[index - 1] : null;
  const next = index >= 0 && index < MODULES.length - 1 ? MODULES[index + 1] : null;

  return (
    <article className="module">
      <p className="module__eyebrow">
        {info?.section}
        {info ? ` · модуль ${index + 1} из ${MODULES.length}` : null}
      </p>
      <h1 className="module__title">{title}</h1>
      <p className="module__subtitle">{subtitle}</p>
      <div className="workspace">
        <section className="scene" aria-label="Интерактивная сцена">
          {scene}
          {metrics && metrics.length > 0 ? <Metrics items={metrics} /> : null}
        </section>
        <aside className="panel" aria-label="Параметры">
          {formula ? <div className="formula-card">{formula}</div> : null}
          {panel}
        </aside>
      </div>
      <div className="texts">
        <section className="text-block">
          <Markdown source={theory} />
        </section>
        <div className="texts__side">
          <section className="text-block text-block--it">
            <Markdown source={`${IT_HEADING}${practice}`} />
          </section>
          <CodeCard code={code} />
        </div>
      </div>
      <nav className="module-pager" aria-label="Соседние модули">
        {previous ? <Link to={`/${previous.path}`}>← {previous.title}</Link> : <span />}
        <Link to="/">Все модули</Link>
        {next ? <Link to={`/${next.path}`}>{next.title} →</Link> : <span />}
      </nav>
    </article>
  );
}
