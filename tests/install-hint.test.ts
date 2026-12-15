import { describe, expect, test } from "bun:test";
import { shouldShowInstallHint } from "../lib/install-hint";

const IPHONE_SAFARI =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

const MAC_SAFARI =
	"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";

const IPHONE_CHROME =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.153 Mobile/15E148 Safari/604.1";

const IPHONE_FIREFOX =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/127.0 Mobile/15E148 Safari/605.1.15";

const IPHONE_INSTAGRAM_WEBVIEW =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0.0";

const ANDROID_CHROME =
	"Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";

const browsing = {
	userAgent: IPHONE_SAFARI,
	maxTouchPoints: 5,
	standalone: false,
	dismissed: false,
};

describe("install hint", () => {
	test("shows in iPhone Safari when not installed and not dismissed", () => {
		expect(shouldShowInstallHint(browsing)).toBe(true);
	});

	test("shows in iPad Safari, which reports itself as a Mac but has a touch screen", () => {
		expect(
			shouldShowInstallHint({
				...browsing,
				userAgent: MAC_SAFARI,
				maxTouchPoints: 5,
			}),
		).toBe(true);
	});

	test("stays hidden on a Mac, which has no touch screen", () => {
		expect(
			shouldShowInstallHint({
				...browsing,
				userAgent: MAC_SAFARI,
				maxTouchPoints: 0,
			}),
		).toBe(false);
	});

	test("stays hidden once the app is open from the Home Screen", () => {
		expect(shouldShowInstallHint({ ...browsing, standalone: true })).toBe(
			false,
		);
	});

	test("stays hidden after the person dismissed it", () => {
		expect(shouldShowInstallHint({ ...browsing, dismissed: true })).toBe(
			false,
		);
	});

	test.each([
		["Chrome on iPhone", IPHONE_CHROME],
		["Firefox on iPhone", IPHONE_FIREFOX],
		["an in-app browser on iPhone", IPHONE_INSTAGRAM_WEBVIEW],
		["Chrome on Android", ANDROID_CHROME],
	])("stays hidden in %s, where Share does not mean Safari's Share", (_, userAgent) => {
		expect(shouldShowInstallHint({ ...browsing, userAgent })).toBe(false);
	});
});
