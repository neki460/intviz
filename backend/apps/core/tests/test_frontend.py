import pytest
from django.http import Http404
from django.test import RequestFactory

from apps.core.frontend import page


@pytest.fixture
def site(tmp_path, settings):
    (tmp_path / "index.html").write_text("каталог", encoding="utf-8")
    (tmp_path / "gradient.html").write_text("градиент", encoding="utf-8")
    (tmp_path / "css").mkdir()
    (tmp_path / "css" / "styles.css").write_text("body {}", encoding="utf-8")
    settings.FRONTEND_DIR = tmp_path
    return tmp_path


def content(response) -> str:
    return b"".join(response.streaming_content).decode("utf-8")


@pytest.mark.parametrize(
    ("path", "expected"),
    [
        ("", "каталог"),
        ("gradient", "градиент"),
        ("gradient.html", "градиент"),
        ("css/styles.css", "body {}"),
    ],
)
def test_serves_pages_and_assets(site, path, expected):
    response = page(RequestFactory().get(f"/{path}"), path)
    assert response.status_code == 200
    assert content(response) == expected


@pytest.mark.parametrize("path", ["missing", "../secret.txt", "css/../../secret.txt"])
def test_unknown_and_outside_paths_are_not_served(site, path):
    (site.parent / "secret.txt").write_text("секрет", encoding="utf-8")
    with pytest.raises(Http404):
        page(RequestFactory().get("/"), path)


def test_missing_page_uses_404_template(site):
    (site / "404.html").write_text("не найдено", encoding="utf-8")
    response = page(RequestFactory().get("/missing"), "missing")
    assert response.status_code == 404
    assert content(response) == "не найдено"
