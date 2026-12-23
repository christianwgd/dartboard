/** Resolves to null when `work` takes longer than `ms`. The work itself goes on. */
export function within<T>(work: Promise<T>, ms: number): Promise<T | null> {
	return new Promise((resolve, reject) => {
		const timer = setTimeout(() => resolve(null), ms);
		work.then(resolve, reject).finally(() => clearTimeout(timer));
	});
}
