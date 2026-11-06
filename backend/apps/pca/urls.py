from django.urls import path

from .views import PcaView

urlpatterns = [
    path("analyze/", PcaView.as_view(), name="pca-analyze"),
]
