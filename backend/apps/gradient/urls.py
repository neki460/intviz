from django.urls import path

from .views import DescentView, PresetsView

urlpatterns = [
    path("presets/", PresetsView.as_view(), name="gradient-presets"),
    path("descent/", DescentView.as_view(), name="gradient-descent"),
]
