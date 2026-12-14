export type PushInputs = {
	pushSupported: boolean;
	ios: boolean;
	standalone: boolean;
	permission: NotificationPermission;
	subscribed: boolean;
	keyReady: boolean;
};

export type PushState = "on" | "off" | "install" | "blocked" | "unavailable";

export function pushState(inputs: PushInputs): PushState {
	if (inputs.subscribed) return "on";

	if (inputs.ios && !inputs.standalone) return "install";

	if (!inputs.pushSupported || !inputs.keyReady) return "unavailable";

	return inputs.permission === "denied" ? "blocked" : "off";
}

export function applicationServerKey(base64url: string) {
	const binary = atob(base64url.replaceAll("-", "+").replaceAll("_", "/").padEnd(Math.ceil(base64url.length / 4) * 4, "="));

	return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function savedSubscription({ endpoint, keys }: PushSubscriptionJSON) {
	if (!endpoint || !keys?.p256dh || !keys.auth) return null;

	return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}
