const encoder = new TextEncoder();

export async function signPreviewState(
	secret: string,
	origin: string,
): Promise<string> {
	const originBytes = encoder.encode(origin);

	const signature = await crypto.subtle.sign(
		"HMAC",
		await hmacKey(secret, "sign"),
		originBytes,
	);

	return `${toBase64Url(originBytes)}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function previewOriginFromState(
	secret: string | undefined,
	state: string | null | undefined,
): Promise<string | null> {
	const secretThatAnyoneCouldSignWith = !secret;

	if (secretThatAnyoneCouldSignWith || !state) return null;
	const parts = state.split(".");

	if (parts.length !== 2) return null;
	const originBytes = fromBase64Url(parts[0]);
	const signature = fromBase64Url(parts[1]);

	if (originBytes === null || signature === null) return null;

	const verified = await crypto.subtle.verify(
		"HMAC",
		await hmacKey(secret, "verify"),
		signature,
		originBytes,
	);

	if (!verified) return null;
	const origin = new TextDecoder().decode(originBytes);

	return isPreviewSiteOrigin(origin) ? origin : null;
}

function isPreviewSiteOrigin(origin: string): boolean {
	let url: URL;

	try {
		url = new URL(origin);
	} catch {
		return false;
	}

	const isBareOrigin = url.origin === origin;

	return (
		url.protocol === "https:" &&
		url.hostname.endsWith(".convex.site") &&
		url.port === "" &&
		isBareOrigin
	);
}

function hmacKey(secret: string, usage: "sign" | "verify") {
	return crypto.subtle.importKey(
		"raw",
		encoder.encode(secret),
		{ name: "HMAC", hash: "SHA-256" },
		false,
		[usage],
	);
}

function toBase64Url(bytes: Uint8Array): string {
	return btoa(String.fromCharCode(...bytes))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> | null {
	if (!/^[A-Za-z0-9_-]+$/.test(text)) return null;

	try {
		const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));

		return Uint8Array.from(binary, (char) => char.charCodeAt(0));
	} catch {
		return null;
	}
}
