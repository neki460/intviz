"""Раздача статического клиента из frontend/public при локальной разработке (DEBUG)."""

from pathlib import Path

from django.conf import settings
from django.http import Http404
from django.views.static import serve


def frontend_root() -> Path:
    return Path(settings.FRONTEND_DIR)


def page(request, path: str = ""):
    """Отдаёт файл клиента; адрес /gradient соответствует файлу gradient.html, как в Nginx."""
    root = frontend_root()
    clean = path.strip("/")
    candidates = [clean, f"{clean}.html", f"{clean}/index.html"] if clean else ["index.html"]
    for candidate in candidates:
        target = (root / candidate).resolve()
        if target.is_file() and target.is_relative_to(root.resolve()):
            return serve(request, candidate, document_root=root)
    if (root / "404.html").is_file():
        response = serve(request, "404.html", document_root=root)
        response.status_code = 404
        return response
    raise Http404("Страница не найдена")
