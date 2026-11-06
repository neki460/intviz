from django.urls import path

from .views import CurvesView, SortsView

urlpatterns = [
    path("sorts/", SortsView.as_view(), name="complexity-sorts"),
    path("curves/", CurvesView.as_view(), name="complexity-curves"),
]
