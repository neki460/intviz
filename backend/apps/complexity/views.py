from apps.core.http import api_view, choice, integer, text

from .services import curves, sorting_report


@api_view("GET")
def sorts(request, data):
    return sorting_report()


@api_view("POST")
def curves_view(request, data):
    return curves(
        n_max=integer(data, "n_max", 10, 10_000_000, default=1000),
        points=integer(data, "points", 2, 400, default=120),
        expression=text(data, "expression", 200) or None,
        spacing=choice(data, "spacing", ("log", "linear"), default="log"),
    )
