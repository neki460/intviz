from django.urls import path

from .mvp_views import CurvesView, DijkstraView, SortsView
from .views import FormulaParseView, HealthView, SequenceView

urlpatterns = [
    path("complexity/curves/", CurvesView.as_view(), name="complexity-curves"),
    path("complexity/sorts/", SortsView.as_view(), name="complexity-sorts"),
    path("graphs/dijkstra/", DijkstraView.as_view(), name="graphs-dijkstra"),
    path("sequence/terms/", SequenceView.as_view(), name="sequence-terms"),
    path("health/", HealthView.as_view(), name="health"),
    path("formulas/parse/", FormulaParseView.as_view(), name="formula-parse"),
]
