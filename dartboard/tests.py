from django.urls import reverse
from django.contrib import auth
import tempfile
from pathlib import Path

from django.test import SimpleTestCase, TestCase, override_settings
from faker import Faker

from player.models import Player

User = auth.get_user_model()


class IndexTest(TestCase):

    def setUp(self) -> None:
        self.fake = Faker('de_DE')
        self.user = User.objects.create(
            username=self.fake.user_name(),
            first_name=self.fake.first_name(),
            last_name=self.fake.last_name(),
            password=self.fake.password()
        )
        self.player = Player.objects.create(
            user=self.user,
            nickname='Test'
        )

    def test_index_unauthenticated(self):
        response = self.client.get(reverse('home'))
        # Should be redirected to log in
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response.url, f"{reverse('login')}?next=/classic/")

    def test_root_opens_new_app(self):
        response = self.client.get('/')
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response.url, '/app/')

    def test_index_authenticated(self):
        self.client.force_login(self.user)
        response = self.client.get(reverse('home'))
        self.assertEqual(response.status_code, 200)
        self.assertTemplateUsed(response, 'index.html')


class HealthzTest(TestCase):

    def test_healthz(self):
        response = self.client.get(reverse('healthz'))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['status'], 'ok')
        self.assertIn('version', response.json())


class SpaServingTest(TestCase):
    """The built SvelteKit app is served under /app/ with SPA fallback and cache headers."""

    IMMUTABLE = 'max-age=31536000, immutable'

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls._tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls._tmp.cleanup)
        cls.build = Path(cls._tmp.name)
        (cls.build / 'index.html').write_text('<!doctype html><title>spa</title>')
        (cls.build / 'robots.txt').write_text('User-agent: *')
        (cls.build / 'service-worker.js').write_text('// sw')
        immutable = cls.build / '_app' / 'immutable' / 'entry'
        immutable.mkdir(parents=True)
        (immutable / 'start.abc123.js').write_text('console.log(1)')
        (cls.build / '_app' / 'version.json').write_text('{"version":"1"}')
        cls.override = override_settings(WEB_BUILD_DIR=cls.build)
        cls.override.enable()
        cls.addClassCleanup(cls.override.disable)

    def body(self, response):
        return b''.join(response.streaming_content).decode()

    def test_index_and_fallback(self):
        # (url, expected status) - every non-file path under /app/ is a client route.
        cases = [
            '/app/',
            '/app/some/deep/link',
            '/app/matches/42/',
            '/app/index.html',
            '/app/no-such.txt',
        ]
        for url in cases:
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.status_code, 200)
                self.assertIn('<title>spa</title>', self.body(response))
                self.assertEqual(response['Cache-Control'], 'no-cache')

    def test_app_without_slash_redirects(self):
        response = self.client.get('/app')
        self.assertEqual(response.status_code, 301)
        self.assertEqual(response.url, '/app/')

    def test_cache_headers(self):
        cases = [
            ('/app/_app/immutable/entry/start.abc123.js', self.IMMUTABLE),
            ('/app/_app/version.json', 'no-cache'),
            ('/app/service-worker.js', 'no-cache'),
            ('/app/robots.txt', 'no-cache'),
        ]
        for url, expected in cases:
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response['Cache-Control'], expected)

    def test_missing_build_artefacts_are_404_not_html(self):
        for url in ['/app/_app/immutable/entry/gone.js', '/app/_app/nope.json']:
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 404)

    def test_path_traversal_is_not_served(self):
        response = self.client.get('/app/..%2f..%2fmanage.py')
        self.assertNotEqual(response.status_code, 200)

    def test_other_routes_keep_working(self):
        cases = [
            ('/healthz', 200),
            ('/', 302),
            ('/accounts/login/', 200),
            ('/admin/login/', 200),
        ]
        for url, status in cases:
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, status)


class SpaMissingBuildTest(SimpleTestCase):
    def test_missing_build_gives_helpful_503(self):
        with tempfile.TemporaryDirectory() as tmp:
            with override_settings(WEB_BUILD_DIR=Path(tmp) / 'nope'):
                for url in ['/app/', '/app/deep/link']:
                    with self.subTest(url=url):
                        response = self.client.get(url)
                        self.assertEqual(response.status_code, 503)
                        self.assertIn('pnpm', response.content.decode())
