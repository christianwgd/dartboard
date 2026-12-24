<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/static/brand/mark.svg">
    <img src="web/static/brand/mark-day.svg" width="160" alt="Dartboard logo" />
  </picture>
</p>

<h1 align="center">Dartboard</h1>

<p align="center">
  Self-hosted darts scoring with leagues and long-term statistics.<br/>
  Built with Django — runs anywhere Docker runs, including a Raspberry Pi.
</p>

<p align="center">
  <a href="https://christianwgd.github.io/dartboard/demo/"><strong>Try the demo</strong></a>: no sign-in, nothing is saved.
</p>

<div align="center">

[![Tests](https://github.com/christianwgd/dartboard/actions/workflows/django-test.yml/badge.svg)](https://github.com/christianwgd/dartboard/actions/workflows/django-test.yml)
[![Docker](https://github.com/christianwgd/dartboard/actions/workflows/docker.yml/badge.svg)](https://github.com/christianwgd/dartboard/pkgs/container/dartboard)
[![codecov](https://codecov.io/gh/christianwgd/dartboard/graph/badge.svg?token=O4MWGYV52K)](https://codecov.io/gh/christianwgd/dartboard)
[![Release](https://img.shields.io/github/v/release/christianwgd/dartboard?sort=semver)](https://github.com/christianwgd/dartboard/releases)
[![Docs](https://img.shields.io/badge/docs-mkdocs%20material-0f5132)](https://christianwgd.github.io/dartboard/)

</div>

## Quick start

```bash
docker run -d --name dartboard -p 8000:8000 -v dartboard-data:/data \
  -e DJANGO_SUPERUSER_USERNAME=admin -e DJANGO_SUPERUSER_PASSWORD=change-me \
  ghcr.io/christianwgd/dartboard:latest
```

Open <http://localhost:8000> and sign in. Or use the bundled [`docker-compose.yml`](docker-compose.yml):

```bash
docker compose up -d
```

## Features

- **X01 matches** — 501/301, first-to-N legs, straight / double / master out
- **Cricket** — standard, cutthroat or no points, every dart one tap
- **Achievements** — medals for every player, handed out with a flourish when a match ends
- **Around the Clock** — 1 to 20 and the bull, with any hit, skipping ahead or doubles only
- **Computer opponents** — for all three games, at any average from 10 to 120
- **Training** — Bob's 27, checkouts and 100 darts at one field, with progress over time
- **Players & leagues** with per-league managers
- **Every turn stored** for long-term statistics
- **Production-ready image** — multi-arch, auto migrations, health check, single `/data` volume

## Documentation

Full docs — configuration, reverse proxy, backups, development and releases — at
**<https://christianwgd.github.io/dartboard/>** (sources in [`docs/`](docs)).

## Development

```bash
uv venv && source .venv/bin/activate
uv pip install -r requirements.txt -r test-requirements.txt
python manage.py migrate && python manage.py runserver
pytest && ruff check .
```

Commits follow [Conventional Commits](https://www.conventionalcommits.org/); releases, the changelog
and Docker images are produced automatically by release-please. See [Releases](docs/releasing.md).

## License

[MIT](LICENSE)
