from django.urls import path

from .views import FormulaParseView, HealthView

urlpatterns = [
    path("health/", HealthView.as_view(), name="health"),
    path("formulas/parse/", FormulaParseView.as_view(), name="formula-parse"),
]
