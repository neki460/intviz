from django.conf import settings
from django.urls import include, path, re_path

from apps.core.frontend import page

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

if settings.DEBUG:
    # В разработке Django отдаёт и клиент; в Docker это делает Nginx.
    urlpatterns.append(re_path(r"^(?!api/)(?P<path>.*)$", page))

handler404 = "apps.core.errors.not_found"
handler500 = "apps.core.errors.server_error"
