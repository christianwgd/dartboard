// Small polyfills for Safari 15 (iPadOS 15). Imported first in the root layout.

if (!Array.prototype.at) {
	Object.defineProperty(Array.prototype, 'at', {
		configurable: true,
		writable: true,
		value: function at(this: unknown[], index: number) {
			const n = Math.trunc(Number(index)) || 0;
			const i = n < 0 ? this.length + n : n;
			return i >= 0 && i < this.length ? this[i] : undefined;
		}
	});
}

if (!Object.hasOwn) {
	Object.defineProperty(Object, 'hasOwn', {
		configurable: true,
		writable: true,
		value: (obj: object, key: PropertyKey) => Object.prototype.hasOwnProperty.call(obj, key)
	});
}

if (typeof globalThis.structuredClone !== 'function') {
	// JSON fallback: fine for the plain data we store (no Date, Map, undefined, ...).
	globalThis.structuredClone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
}

if (globalThis.crypto && typeof globalThis.crypto.randomUUID !== 'function') {
	Object.defineProperty(globalThis.crypto, 'randomUUID', {
		configurable: true,
		writable: true,
		value: () => {
			const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
			b[6] = (b[6] & 0x0f) | 0x40;
			b[8] = (b[8] & 0x3f) | 0x80;
			const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
			return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
		}
	});
}
