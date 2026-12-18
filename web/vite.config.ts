import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

const django = 'http://localhost:8000';

export default defineConfig({
	plugins: [
		sveltekit({
			adapter: adapter({ fallback: 'index.html' }),
			// The new app lives under /app while the old Django UI keeps /.
			paths: { base: '/app' }
		})
	],
	build: {
		// Safari 15 on iPadOS 15 is the floor.
		target: 'safari15',
		cssTarget: 'safari15'
	},
	server: {
		proxy: Object.fromEntries(
			['/api', '/healthz', '/admin', '/accounts', '/static', '/media'].map((path) => [
				path,
				{ target: django, changeOrigin: true }
			])
		)
	},
	test: {
		environment: 'jsdom',
		include: ['src/**/*.test.ts']
	}
});
