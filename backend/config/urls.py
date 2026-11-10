from django.conf import settings
from django.urls import include, path, re_path

from apps.core.frontend import page

urlpatterns = [
    path("api/", include("apps.core.urls")),
    path("api/linear/", include("apps.linear.urls")),
    path("api/gradient/", include("apps.gradient.urls")),
    path("api/convolution/", include("apps.convolution.urls")),
]

if settings.DEBUG:
    # В разработке Django отдаёт и клиент; в Docker это делает Nginx.
    urlpatterns.append(re_path(r"^(?!api/)(?P<path>.*)$", page))

handler404 = "apps.core.errors.not_found"
handler500 = "apps.core.errors.server_error"
