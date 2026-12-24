---
hide:
  - navigation
  - toc
---

<div class="hero" markdown>

![Dartboard](assets/logo-day.svg#only-light)
![Dartboard](assets/logo.svg#only-dark)

# Dartboard

Self-hosted darts scoring for your club or living room — with long-term statistics,
leagues and a fast, tablet-friendly scoreboard.

[Get started](installation.md){ .md-button .md-button--primary }
[Try the demo](https://christianwgd.github.io/dartboard/demo/){ .md-button target=_blank }
[View on GitHub](https://github.com/christianwgd/dartboard){ .md-button }

</div>

## Up and running in one command

```bash
docker run -d --name dartboard -p 8000:8000 -v dartboard-data:/data \
  -e DJANGO_SUPERUSER_USERNAME=admin -e DJANGO_SUPERUSER_PASSWORD=change-me \
  ghcr.io/christianwgd/dartboard:latest
```

Open <http://localhost:8000>, sign in as `admin`, and start throwing.

<div class="grid cards" markdown>

-   :material-bullseye-arrow: **X01 scoring**

    501 / 301 matches, first-to-N legs, straight, double or master out.

-   :material-account-group: **Players & leagues**

    Organise players into leagues, each with its own managers.

-   :material-chart-line: **Statistics**

    Every turn and dart is stored, so you keep your history forever.

-   :material-docker: **Production-ready image**

    Multi-arch (amd64/arm64), migrations on start, health check, persistent volume.

</div>
