// Generates src/lib/api/schema.d.ts from the committed OpenAPI schema.
// `--check` compares instead of writing, so CI fails when the output is stale.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import openapiTS, { astToString } from 'openapi-typescript';

const source = new URL('../../shared/openapi.json', import.meta.url);
const target = new URL('../src/lib/api/schema.d.ts', import.meta.url);

const ast = await openapiTS(JSON.parse(readFileSync(source, 'utf8')));
const next = astToString(ast);

if (process.argv.includes('--check')) {
	let current = '';
	try {
		current = readFileSync(target, 'utf8');
	} catch {
		// Missing file counts as stale.
	}
	if (current !== next) {
		console.error(`${fileURLToPath(target)} is stale. Run "pnpm api:gen" and commit the result.`);
		process.exit(1);
	}
	console.log('API types are up to date.');
} else {
	writeFileSync(target, next);
	console.log(`Wrote ${fileURLToPath(target)}`);
}
