export interface DHashOptions {
	width?: number;
	height?: number;
}

const DEFAULT_OPTIONS: Required<DHashOptions> = {
	width: 8,
	height: 8,
};
const DHASH_FETCH_TIMEOUT_MS = 4_000;

function luminance(red: number, green: number, blue: number): number {
	return red * 0.299 + green * 0.587 + blue * 0.114;
}

function createHashCanvas(
	width: number,
	height: number,
): HTMLCanvasElement | OffscreenCanvas | null {
	if (typeof OffscreenCanvas !== "undefined") {
		return new OffscreenCanvas(width, height);
	}
	if (typeof document !== "undefined") {
		const canvas = document.createElement("canvas");
		canvas.width = width;
		canvas.height = height;
		return canvas;
	}
	return null;
}

export function computeDHash(
	source: CanvasImageSource,
	options: DHashOptions = {},
): string {
	const { width, height } = { ...DEFAULT_OPTIONS, ...options };
	const canvas = createHashCanvas(width + 1, height);
	if (!canvas) {
		throw new Error("Unable to create a canvas for dHash");
	}

	const context = canvas.getContext("2d", { willReadFrequently: true }) as
		| CanvasRenderingContext2D
		| OffscreenCanvasRenderingContext2D
		| null;
	if (!context) {
		throw new Error("Unable to create a 2D canvas context for dHash");
	}

	context.drawImage(source, 0, 0, width + 1, height);
	const pixels = context.getImageData(0, 0, width + 1, height).data;
	let bits = "";

	for (let row = 0; row < height; row += 1) {
		for (let column = 0; column < width; column += 1) {
			const left = (row * (width + 1) + column) * 4;
			const right = left + 4;
			const leftGray = luminance(
				pixels[left] ?? 0,
				pixels[left + 1] ?? 0,
				pixels[left + 2] ?? 0,
			);
			const rightGray = luminance(
				pixels[right] ?? 0,
				pixels[right + 1] ?? 0,
				pixels[right + 2] ?? 0,
			);
			bits += leftGray < rightGray ? "1" : "0";
		}
	}

	return Number.parseInt(bits, 2).toString(16).padStart(16, "0");
}

/**
 * Computes a 64-bit dHash off the tab's main thread (e.g. in the background worker)
 * using `fetch` + `createImageBitmap` + `OffscreenCanvas`. Returns `null` on failure
 * or in unsupported environments so ingestion is never blocked.
 */
export async function computeDHashFromUrl(
	imageUrl: string,
	options: DHashOptions = {},
): Promise<string | null> {
	if (
		typeof fetch !== "function" ||
		typeof createImageBitmap !== "function" ||
		typeof OffscreenCanvas === "undefined"
	) {
		return null;
	}

	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), DHASH_FETCH_TIMEOUT_MS);
	try {
		const response = await fetch(imageUrl, { signal: controller.signal });
		if (!response.ok) {
			return null;
		}
		const blob = await response.blob();
		const bitmap = await createImageBitmap(blob);
		try {
			return computeDHash(bitmap, options);
		} finally {
			bitmap.close();
		}
	} catch {
		return null;
	} finally {
		clearTimeout(timeout);
	}
}
