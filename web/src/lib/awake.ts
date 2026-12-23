// Keeps the screen on while a page is shown. Browsers offer a wake lock only on https. On plain
// http a computer plays a tiny silent video instead, which holds the display the same way.
import clip from '#lib/assets/awake.mp4?inline';

/** `tap`: the browser wants a click before it plays anything. `off`: nothing works here. */
export type Awake = 'on' | 'tap' | 'off';

function silentVideo(): HTMLVideoElement {
	const video = document.createElement('video');
	video.src = clip;
	video.setAttribute('playsinline', '');
	video.setAttribute('aria-hidden', 'true');
	video.disableRemotePlayback = true;
	video.tabIndex = -1;
	video.style.cssText =
		'position:fixed;right:0;bottom:0;width:1px;height:1px;opacity:0.01;pointer-events:none';
	// Safari lets the screen sleep during a video with the loop attribute, so it is rewound by hand.
	video.addEventListener('timeupdate', () => {
		if (video.currentTime > 10) video.currentTime = 0.5;
	});
	return video;
}

export function keepAwake(report: (state: Awake) => void): () => void {
	let lock: WakeLockSentinel | null = null;
	let video: HTMLVideoElement | null = null;
	let gone = false;

	async function ask() {
		if (gone || document.visibilityState !== 'visible') return;
		if ('wakeLock' in navigator) {
			if (lock && !lock.released) return;
			try {
				const got = await navigator.wakeLock.request('screen');
				if (gone) return void got.release();
				lock = got;
				return report('on');
			} catch {
				// Not allowed right now (low battery, say); the next click or visit tries again.
				return gone ? undefined : report('off');
			}
		}
		// On a phone or tablet the video would stop the music that is playing.
		if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return report('off');
		if (!video) {
			video = silentVideo();
			document.body.append(video);
		}
		if (!video.paused) return;
		try {
			await video.play();
			if (!gone) report('on');
		} catch {
			if (!gone) report('tap');
		}
	}

	const events = ['visibilitychange', 'click', 'keydown'] as const;
	for (const name of events) document.addEventListener(name, ask);
	void ask();

	return () => {
		gone = true;
		for (const name of events) document.removeEventListener(name, ask);
		void lock?.release();
		video?.pause();
		video?.remove();
	};
}
