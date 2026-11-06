import os

import pytest

from config.settings import load_env_file


def test_internal_host_is_allowed(api):
    assert api.get("/api/health/", HTTP_HOST="backend").status_code == 200


def test_localhost_with_port_is_allowed(api):
    assert api.get("/api/health/", HTTP_HOST="127.0.0.1:8000").status_code == 200


def test_unknown_host_is_rejected(api):
    assert api.get("/api/health/", HTTP_HOST="evil.example").status_code == 400


def test_env_file_does_not_override_environment(tmp_path, monkeypatch):
    monkeypatch.setenv("INTVIZ_TEST_KEEP", "environment")
    monkeypatch.delenv("INTVIZ_TEST_NEW", raising=False)
    monkeypatch.delenv("INTVIZ_TEST_QUOTED", raising=False)
    env = tmp_path / ".env"
    env.write_text(
        "# комментарий\nINTVIZ_TEST_KEEP=file\nINTVIZ_TEST_NEW = value=1\n"
        'export INTVIZ_TEST_QUOTED="a b"\nbroken line\n',
        encoding="utf-8",
    )
    load_env_file(env)
    assert os.environ["INTVIZ_TEST_KEEP"] == "environment"
    assert os.environ["INTVIZ_TEST_NEW"] == "value=1"
    assert os.environ["INTVIZ_TEST_QUOTED"] == "a b"
    monkeypatch.delenv("INTVIZ_TEST_NEW")
    monkeypatch.delenv("INTVIZ_TEST_QUOTED")


def test_missing_env_file_is_ignored(tmp_path):
    load_env_file(tmp_path / "absent.env")


@pytest.mark.parametrize("path", ["/api/linear/analyze/", "/api/unknown/"])
def test_unknown_routes_return_json_404(api, path):
    response = api.post(path, {}, format="json")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"
