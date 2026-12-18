import { describe, expect, it } from 'vitest';
import { initials, loginPath, safeNext, withoutBase } from './nav.ts';

describe('safeNext', () => {
	it.each([
		['/players', '/players'],
		['/players?x=1#top', '/players?x=1#top'],
		['//evil.example', '/'],
		['https://evil.example', '/'],
		['/\\evil', '/'],
		['/login', '/'],
		['/login?next=/players', '/'],
		['players', '/'],
		['', '/'],
		[null, '/'],
		[undefined, '/']
	] as const)('%j -> %j', (raw, expected) => {
		expect(safeNext(raw)).toBe(expected);
	});
});

describe('loginPath', () => {
	it.each([
		['/', '/login'],
		['/players', '/login?next=%2Fplayers'],
		['/leagues?open=3', '/login?next=%2Fleagues%3Fopen%3D3'],
		['/login', '/login']
	] as const)('%s -> %s', (current, expected) => {
		expect(loginPath(current)).toBe(expected);
	});
});

describe('withoutBase', () => {
	it.each([
		['/app/players', '/app', '/players'],
		['/app', '/app', '/'],
		['/app?x=1', '/app', '/?x=1'],
		['/application', '/app', '/application'],
		['/players', '', '/players']
	] as const)('%s with base %j -> %s', (path, base, expected) => {
		expect(withoutBase(path, base)).toBe(expected);
	});
});

describe('initials', () => {
	it.each([
		['Sam Miller', 'SM'],
		['sam', 'SA'],
		['  Ann  Marie  Lee ', 'AM'],
		['Éva', 'ÉV'],
		['', '?']
	] as const)('%j -> %j', (name, expected) => {
		expect(initials(name)).toBe(expected);
	});
});
