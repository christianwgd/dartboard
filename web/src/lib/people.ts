/** Pure rules for adding players, editing leagues and checking forms before they are sent. */

export const PASSWORD_MIN = 8;
export const NAME_MAX = 150;
export const NICKNAME_MAX = 50;
export const LEAGUE_NAME_MAX = 50;
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

export interface NewPlayerForm {
	firstName: string;
	nickname: string;
	canSignIn: boolean;
	username: string;
	password: string;
}

export function emptyNewPlayer(): NewPlayerForm {
	return { firstName: '', nickname: '', canSignIn: false, username: '', password: '' };
}

/** The plain-language problem with the form, or null when it can be sent. */
export function newPlayerProblem(form: NewPlayerForm): string | null {
	if (!form.firstName.trim()) return 'Please enter a name.';
	if (form.firstName.trim().length > NAME_MAX) return 'The name is too long.';
	if (form.nickname.trim().length > NICKNAME_MAX) return 'The nickname is too long.';
	if (form.canSignIn) {
		if (!form.username.trim()) return 'Please enter a username.';
		if (/\s/.test(form.username.trim())) return 'The username cannot contain spaces.';
		if (form.password.length < PASSWORD_MIN) {
			return `The password needs at least ${PASSWORD_MIN} characters.`;
		}
	}
	return null;
}

/** The request body. Only a player who can sign in sends a username and password. */
export function toCreateBody(form: NewPlayerForm) {
	const body: {
		firstName: string;
		nickname?: string;
		username?: string;
		password?: string;
	} = { firstName: form.firstName.trim() };
	if (form.nickname.trim()) body.nickname = form.nickname.trim();
	if (form.canSignIn) {
		body.username = form.username.trim();
		body.password = form.password;
	}
	return body;
}

export function passwordChangeProblem(
	current: string,
	next: string,
	repeat: string
): string | null {
	if (!current) return 'Please enter your current password.';
	if (next.length < PASSWORD_MIN)
		return `The new password needs at least ${PASSWORD_MIN} characters.`;
	if (next === current) return 'The new password must differ from the current one.';
	if (next !== repeat) return 'The two new passwords are not the same.';
	return null;
}

export function newPasswordProblem(password: string): string | null {
	return password.length < PASSWORD_MIN
		? `The password needs at least ${PASSWORD_MIN} characters.`
		: null;
}

/** Checks a picked file before uploading it; the server checks again. */
export function avatarProblem(file: { type: string; size: number }): string | null {
	if (!AVATAR_TYPES.includes(file.type)) return 'Choose a JPEG, PNG, GIF or WebP picture.';
	if (file.size > AVATAR_MAX_BYTES) return 'The picture is larger than 5 MB.';
	return null;
}

export function splitByActive<T extends { isActive?: boolean }>(
	players: readonly T[]
): { active: T[]; inactive: T[] } {
	return {
		active: players.filter((p) => p.isActive !== false),
		inactive: players.filter((p) => p.isActive === false)
	};
}

export function fullName(firstName: string, lastName: string): string {
	return [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
}

/** Members and managers of a league while it is being edited. Managers are always members. */
export interface LeagueDraft {
	playerIds: number[];
	managerIds: number[];
}

export function setMember(draft: LeagueDraft, id: number, on: boolean): LeagueDraft {
	if (on) {
		return {
			playerIds: draft.playerIds.includes(id) ? [...draft.playerIds] : [...draft.playerIds, id],
			managerIds: [...draft.managerIds]
		};
	}
	if (!canRemoveMember(draft, id)) return { ...draft };
	return {
		playerIds: draft.playerIds.filter((x) => x !== id),
		managerIds: draft.managerIds.filter((x) => x !== id)
	};
}

export function setManager(draft: LeagueDraft, id: number, on: boolean): LeagueDraft {
	if (on) {
		return {
			playerIds: draft.playerIds.includes(id) ? [...draft.playerIds] : [...draft.playerIds, id],
			managerIds: draft.managerIds.includes(id) ? [...draft.managerIds] : [...draft.managerIds, id]
		};
	}
	if (!canRemoveManager(draft, id)) return { ...draft };
	return { playerIds: [...draft.playerIds], managerIds: draft.managerIds.filter((x) => x !== id) };
}

/** A league keeps at least one manager. */
export function canRemoveManager(draft: LeagueDraft, id: number): boolean {
	return !draft.managerIds.includes(id) || draft.managerIds.length > 1;
}

export function canRemoveMember(draft: LeagueDraft, id: number): boolean {
	return canRemoveManager(draft, id);
}

export function leagueProblem(name: string, draft: LeagueDraft): string | null {
	if (!name.trim()) return 'Please enter a league name.';
	if (name.trim().length > LEAGUE_NAME_MAX) return 'The league name is too long.';
	if (draft.managerIds.length === 0) return 'A league needs at least one manager.';
	return null;
}

/** True when the signed-in user may change the league. */
export function canEditLeague(league: { isManager: boolean }, isStaff: boolean): boolean {
	return isStaff || league.isManager;
}
