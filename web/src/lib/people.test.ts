import { describe, expect, it } from 'vitest';
import {
	AVATAR_MAX_BYTES,
	avatarProblem,
	canEditLeague,
	emptyNewPlayer,
	fullName,
	leagueProblem,
	newPlayerProblem,
	passwordChangeProblem,
	setManager,
	setMember,
	splitByActive,
	toCreateBody
} from './people.ts';

describe('newPlayerProblem', () => {
	const ok = { ...emptyNewPlayer(), firstName: 'Max' };
	const cases: [string, Partial<typeof ok>, string | null][] = [
		['a name is enough', {}, null],
		['no name', { firstName: '  ' }, 'Please enter a name.'],
		['long nickname', { nickname: 'x'.repeat(51) }, 'The nickname is too long.'],
		[
			'sign-in needs a username',
			{ canSignIn: true, password: 'longenough' },
			'Please enter a username.'
		],
		[
			'username with a space',
			{ canSignIn: true, username: 'a b', password: 'longenough' },
			'The username cannot contain spaces.'
		],
		[
			'short password',
			{ canSignIn: true, username: 'max', password: 'short' },
			'The password needs at least 8 characters.'
		],
		['sign-in complete', { canSignIn: true, username: 'max', password: 'longenough' }, null],
		['login fields ignored without sign-in', { username: '', password: '' }, null]
	];
	for (const [label, change, expected] of cases) {
		it(label, () => expect(newPlayerProblem({ ...ok, ...change })).toBe(expected));
	}
});

describe('toCreateBody', () => {
	it('sends only the name for a player without sign-in', () => {
		const form = { ...emptyNewPlayer(), firstName: ' Max ', username: 'left', password: 'over' };
		expect(toCreateBody(form)).toEqual({ firstName: 'Max' });
	});
	it('adds nickname, username and password when asked for', () => {
		const form = {
			firstName: 'Max',
			nickname: ' Maxi ',
			canSignIn: true,
			username: ' max ',
			password: ' pw '
		};
		expect(toCreateBody(form)).toEqual({
			firstName: 'Max',
			nickname: 'Maxi',
			username: 'max',
			password: ' pw '
		});
	});
});

describe('passwordChangeProblem', () => {
	const cases: [string, [string, string, string], string | null][] = [
		['fine', ['old-secret', 'new-secret', 'new-secret'], null],
		['no current', ['', 'new-secret', 'new-secret'], 'Please enter your current password.'],
		['short', ['old-secret', 'short', 'short'], 'The new password needs at least 8 characters.'],
		[
			'same',
			['old-secret', 'old-secret', 'old-secret'],
			'The new password must differ from the current one.'
		],
		[
			'mismatch',
			['old-secret', 'new-secret', 'new-secreT'],
			'The two new passwords are not the same.'
		]
	];
	for (const [label, args, expected] of cases) {
		it(label, () => expect(passwordChangeProblem(...args)).toBe(expected));
	}
});

describe('avatarProblem', () => {
	const cases: [string, { type: string; size: number }, string | null][] = [
		['png', { type: 'image/png', size: 1000 }, null],
		['exactly 5 MB', { type: 'image/webp', size: AVATAR_MAX_BYTES }, null],
		[
			'too big',
			{ type: 'image/jpeg', size: AVATAR_MAX_BYTES + 1 },
			'The picture is larger than 5 MB.'
		],
		['svg', { type: 'image/svg+xml', size: 10 }, 'Choose a JPEG, PNG, GIF or WebP picture.'],
		['no type', { type: '', size: 10 }, 'Choose a JPEG, PNG, GIF or WebP picture.']
	];
	for (const [label, file, expected] of cases) {
		it(label, () => expect(avatarProblem(file)).toBe(expected));
	}
});

describe('splitByActive', () => {
	it('keeps players without the flag active', () => {
		const result = splitByActive([
			{ id: 1 },
			{ id: 2, isActive: false },
			{ id: 3, isActive: true }
		]);
		expect(result.active.map((p) => p.id)).toEqual([1, 3]);
		expect(result.inactive.map((p) => p.id)).toEqual([2]);
	});
});

describe('fullName', () => {
	it('joins what exists', () => {
		expect(fullName(' Max ', ' Muster ')).toBe('Max Muster');
		expect(fullName('Max', '')).toBe('Max');
	});
});

describe('league draft', () => {
	const draft = { playerIds: [1, 2, 3], managerIds: [1] };

	it('adds a member once', () => {
		expect(setMember(draft, 4, true).playerIds).toEqual([1, 2, 3, 4]);
		expect(setMember(draft, 2, true).playerIds).toEqual([1, 2, 3]);
	});
	it('removes a member and their manager role', () => {
		const two = { playerIds: [1, 2, 3], managerIds: [1, 2] };
		expect(setMember(two, 2, false)).toEqual({ playerIds: [1, 3], managerIds: [1] });
	});
	it('keeps the last manager', () => {
		expect(setMember(draft, 1, false)).toEqual(draft);
		expect(setManager(draft, 1, false)).toEqual(draft);
	});
	it('a new manager becomes a member', () => {
		expect(setManager(draft, 9, true)).toEqual({ playerIds: [1, 2, 3, 9], managerIds: [1, 9] });
	});
	it('does not change its input', () => {
		const before = JSON.stringify(draft);
		setMember(draft, 5, true);
		setManager(draft, 2, true);
		expect(JSON.stringify(draft)).toBe(before);
	});
});

describe('leagueProblem', () => {
	const draft = { playerIds: [1], managerIds: [1] };
	it('checks name and managers', () => {
		expect(leagueProblem('Pub', draft)).toBeNull();
		expect(leagueProblem(' ', draft)).toBe('Please enter a league name.');
		expect(leagueProblem('x'.repeat(51), draft)).toBe('The league name is too long.');
		expect(leagueProblem('Pub', { playerIds: [1], managerIds: [] })).toBe(
			'A league needs at least one manager.'
		);
	});
});

describe('canEditLeague', () => {
	it('allows managers and staff', () => {
		expect(canEditLeague({ isManager: true }, false)).toBe(true);
		expect(canEditLeague({ isManager: false }, true)).toBe(true);
		expect(canEditLeague({ isManager: false }, false)).toBe(false);
	});
});
