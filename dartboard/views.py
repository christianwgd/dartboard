# -*- coding: utf-8 -*-
from pathlib import Path

from django.conf import settings
from django.contrib.auth.decorators import login_required
from django.core.exceptions import SuspiciousFileOperation
from django.db import connection
from django.http import Http404, HttpResponse, JsonResponse
from django.shortcuts import render
from django.utils._os import safe_join
from django.views.static import serve

from dartboard import __version__


@login_required(login_url='/accounts/login/')
def index(request):
    return render(request, 'index.html', {})


def healthz(request):
    """Liveness/readiness probe used by the Docker HEALTHCHECK."""
    with connection.cursor() as cursor:
        cursor.execute('SELECT 1')
    return JsonResponse({'status': 'ok', 'version': __version__})


IMMUTABLE_PREFIX = '_app/immutable/'
NO_CACHE_FILES = {'index.html', 'service-worker.js', 'sw.js'}


def spa(request, path=''):
    """Serve the built SvelteKit app under /app/.

    Real files come from the build directory (hashed assets cached for a year,
    everything else revalidated); any other path is a client-side route and
    gets index.html so deep links work.
    """
    root = settings.WEB_BUILD_DIR
    index = root / 'index.html'
    if not index.is_file():
        return HttpResponse(
            'The web app has not been built. Run "pnpm install && pnpm build" in web/, '
            'or set DARTBOARD_WEB_BUILD to a build directory.\n',
            status=503,
            content_type='text/plain; charset=utf-8',
        )

    try:
        target = safe_join(root, path) if path else None
    except SuspiciousFileOperation:  # path escapes the build dir
        raise Http404 from None

    if target is not None and Path(target).is_file():
        response = serve(request, path, document_root=root)
        if path.startswith(IMMUTABLE_PREFIX):
            response['Cache-Control'] = 'max-age=31536000, immutable'
        else:
            response['Cache-Control'] = 'no-cache'
        return response

    # A missing build artefact must stay a 404 instead of turning into HTML.
    if path.startswith('_app/') or path in NO_CACHE_FILES:
        raise Http404 from None

    response = serve(request, 'index.html', document_root=root)
    response['Cache-Control'] = 'no-cache'
    return response
