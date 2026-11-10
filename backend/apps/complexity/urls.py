from django.urls import path

from . import views

urlpatterns = [
    path("sorts/", views.sorts, name="complexity-sorts"),
    path("curves/", views.curves_view, name="complexity-curves"),
]
