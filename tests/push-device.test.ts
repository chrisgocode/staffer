import { expect, test } from "bun:test";
import { applicationServerKey, pushState, savedSubscription } from "../lib/push-device";

const ready = { pushSupported: true, ios: false, standalone: false, permission: "default" as const, subscribed: false, keyReady: true };

test("a device is on once subscribed, and otherwise says what stands in the way", () => {
	expect(pushState(ready)).toBe("off");
	expect(pushState({ ...ready, subscribed: true })).toBe("on");
	expect(pushState({ ...ready, permission: "denied" })).toBe("blocked");
	expect(pushState({ ...ready, ios: true, pushSupported: false })).toBe("install");
	expect(pushState({ ...ready, ios: true, standalone: true })).toBe("off");
	expect(pushState({ ...ready, pushSupported: false })).toBe("unavailable");
	expect(pushState({ ...ready, keyReady: false })).toBe("unavailable");
});

test("the deployment's public key becomes the bytes the push service expects", () => {
	expect([...applicationServerKey("AQID_-8")]).toEqual([1, 2, 3, 255, 239]);
});

test("a browser subscription is saved as its endpoint and keys", () => {
	expect(savedSubscription({ endpoint: "https://push.example/1", keys: { p256dh: "p", auth: "a" } }))
		.toEqual({ endpoint: "https://push.example/1", keys: { p256dh: "p", auth: "a" } });
	expect(savedSubscription({ endpoint: "https://push.example/1" })).toBeNull();
});
