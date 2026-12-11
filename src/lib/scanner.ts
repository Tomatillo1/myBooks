/**
 * Lecture des codes-barres de livres (EAN-13 978 / 979) dans le flux de la caméra.
 * Safari (iPhone) n'a pas BarcodeDetector : on utilise zxing-wasm, servi par l'app
 * (pas de CDN), chargé seulement à l'ouverture du scanner.
 */
import { isIsbn13 } from '$lib/isbn';

type Reader = typeof import('zxing-wasm/reader');
let reader: Promise<Reader> | null = null;

function loadReader(): Promise<Reader> {
	reader ??= Promise.all([
		import('zxing-wasm/reader'),
		import('zxing-wasm/reader/zxing_reader.wasm?url')
	]).then(([z, wasm]) => {
		z.prepareZXingModule({
			overrides: {
				locateFile: (path: string, prefix: string) =>
					path.endsWith('.wasm') ? wasm.default : prefix + path
			},
			fireImmediately: true
		});
		return z;
	});
	return reader;
}

/** Précharge le module (à l'ouverture de la page). */
export const warmUp = () => loadReader().then(() => undefined);

/**
 * Cherche un ISBN dans la zone centrale de l'image de la caméra.
 * `canvas` est réutilisé d'une image à l'autre.
 */
export async function scanFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement) {
	const vw = video.videoWidth;
	const vh = video.videoHeight;
	if (!vw || !vh) return null;
	// Bande centrale (le cadre visé), un peu plus large que le cadre affiché
	const w = Math.round(vw * 0.9);
	const h = Math.round(Math.min(vh * 0.5, w * 0.6));
	const scale = Math.min(1, 1280 / w);
	canvas.width = Math.round(w * scale);
	canvas.height = Math.round(h * scale);
	const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
	ctx.drawImage(video, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
	const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
	const z = await loadReader();
	const results = await z.readBarcodes(data, {
		formats: ['EAN13'],
		tryHarder: true,
		tryRotate: false,
		tryInvert: false,
		maxNumberOfSymbols: 1
	});
	for (const r of results) {
		const t = r.text.replace(/\D/g, '').slice(0, 13);
		if (r.isValid && isIsbn13(t)) return t;
	}
	return null;
}

/** Petit « bip » de confirmation (Web Audio, pas de fichier son). */
let audio: AudioContext | null = null;
export function beep() {
	try {
		audio ??= new AudioContext();
		const o = audio.createOscillator();
		const g = audio.createGain();
		o.type = 'sine';
		o.frequency.value = 1320;
		g.gain.setValueAtTime(0.0001, audio.currentTime);
		g.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + 0.01);
		g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.12);
		o.connect(g).connect(audio.destination);
		o.start();
		o.stop(audio.currentTime + 0.13);
	} catch {
		/* pas de son : tant pis */
	}
	navigator.vibrate?.(40);
}

/** Débloque l'audio sur iPhone (doit être appelé pendant un toucher). */
export function unlockAudio() {
	try {
		audio ??= new AudioContext();
		void audio.resume();
	} catch {
		/* rien */
	}
}
