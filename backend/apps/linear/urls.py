from django.urls import path

from .views import AnalyzeView, PresetsView

urlpatterns = [
    path("presets/", PresetsView.as_view(), name="linear-presets"),
    path("analyze/", AnalyzeView.as_view(), name="linear-analyze"),
]
