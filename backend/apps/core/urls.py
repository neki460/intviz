from django.urls import path

from .views import FormulaParseView, HealthView, SequenceView

urlpatterns = [
    path("sequence/terms/", SequenceView.as_view(), name="sequence-terms"),
    path("health/", HealthView.as_view(), name="health"),
    path("formulas/parse/", FormulaParseView.as_view(), name="formula-parse"),
]
