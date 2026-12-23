# Reverse proxy & HTTPS

On a home network, plain `http://<host>:8000` is fine, but
[opening without a connection](app.md#without-a-connection) needs HTTPS. If you expose Dartboard via a domain,
put it behind a TLS-terminating reverse proxy and set:

```yaml
environment:
  DJANGO_ALLOWED_HOSTS: darts.example.com
  DJANGO_CSRF_TRUSTED_ORIGINS: https://darts.example.com
  DJANGO_BEHIND_PROXY: "true"
```

=== "Caddy"

    ```caddy
    darts.example.com {
        reverse_proxy dartboard:8000
    }
    ```

=== "Traefik"

    ```yaml
    labels:
      - traefik.enable=true
      - traefik.http.routers.dartboard.rule=Host(`darts.example.com`)
      - traefik.http.routers.dartboard.entrypoints=websecure
      - traefik.http.routers.dartboard.tls.certresolver=letsencrypt
      - traefik.http.services.dartboard.loadbalancer.server.port=8000
    ```

=== "nginx"

    ```nginx
    server {
        server_name darts.example.com;
        location / {
            proxy_pass http://127.0.0.1:8000;
            proxy_set_header Host $host;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        }
    }
    ```
