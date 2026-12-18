# -*- coding: utf-8 -*-
from django.contrib.auth.decorators import login_required
from django.db import connection
from django.http import JsonResponse
from django.shortcuts import render

from dartboard import __version__


@login_required(login_url='/accounts/login/')
def index(request):
    return render(request, 'index.html', {})


def healthz(request):
    """Liveness/readiness probe used by the Docker HEALTHCHECK."""
    with connection.cursor() as cursor:
        cursor.execute('SELECT 1')
    return JsonResponse({'status': 'ok', 'version': __version__})
