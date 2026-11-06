from django.urls import path

from .views import KeysView, PrimesView

urlpatterns = [
    path("primes/", PrimesView.as_view(), name="rsa-primes"),
    path("keys/", KeysView.as_view(), name="rsa-keys"),
]
