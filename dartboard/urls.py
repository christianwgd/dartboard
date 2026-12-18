"""dartboard URL Configuration

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/4.0/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.conf import settings
from django.contrib import admin
from django.urls import path, include, re_path
from django.views.static import serve
from django.utils.translation import gettext as _
from django.views.generic import RedirectView


# Admin Site Config
from api.views import api
from dartboard import views

admin.sites.AdminSite.site_header = _('Dartboard administration')
admin.sites.AdminSite.site_title = _('Dartboard administration')


urlpatterns = [
    path('admin/', admin.site.urls),
    path('accounts/', include('accounts.urls')),
    # The new app is the default; the old screens stay under /classic/ until they are removed.
    path('', RedirectView.as_view(url='/app/', permanent=False), name='root'),
    path('classic/', views.index, name='home'),
    path('player/', include('player.urls')),
    path('match/', include('match.urls')),
    path("unicorn/", include("django_unicorn.urls")),
    path('api/v1/', api.urls),
    path('healthz', views.healthz, name='healthz'),
]

if settings.SERVE_MEDIA:
    urlpatterns += [
        re_path(r'^media/(?P<path>.*)$', serve, {'document_root': settings.MEDIA_ROOT}),
    ]

# SvelteKit app: keep this last so it never shadows a real route.
urlpatterns += [
    path('app/', views.spa, {'path': ''}, name='app'),
    path('app/<path:path>', views.spa, name='app-path'),
]
