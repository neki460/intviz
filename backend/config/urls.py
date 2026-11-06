from django.urls import include, path

urlpatterns = [
    path("api/", include("apps.core.urls")),
    path("api/gradient/", include("apps.gradient.urls")),
    path("api/convolution/", include("apps.convolution.urls")),
    path("api/complexity/", include("apps.complexity.urls")),
    path("api/graphs/", include("apps.graphs.urls")),
    path("api/pca/", include("apps.pca.urls")),
    path("api/abtest/", include("apps.abtest.urls")),
    path("api/rsa/", include("apps.rsa.urls")),
    path("api/svd/", include("apps.svd.urls")),
]

handler404 = "apps.core.errors.not_found"
handler500 = "apps.core.errors.server_error"
