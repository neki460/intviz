from django.urls import path

from .views import ApplyView, PresetsView

urlpatterns = [
    path("presets/", PresetsView.as_view(), name="convolution-presets"),
    path("apply/", ApplyView.as_view(), name="convolution-apply"),
]
