from django.urls import path

from .views import DijkstraView

urlpatterns = [
    path("dijkstra/", DijkstraView.as_view(), name="graphs-dijkstra"),
]
