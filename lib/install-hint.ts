export type InstallHintInputs = {
	userAgent: string;
	maxTouchPoints: number;
	standalone: boolean;
	dismissed: boolean;
};

const IOS_DEVICE = /iPhone|iPad|iPod/;
const SAFARI = /Version\/[\d.]+.*Safari\//;
const OTHER_IOS_BROWSER = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|DuckDuckGo/;

export function onIos({ userAgent, maxTouchPoints }: Pick<InstallHintInputs, "userAgent" | "maxTouchPoints">) {
	return IOS_DEVICE.test(userAgent) || (userAgent.includes("Macintosh") && maxTouchPoints > 1);
}

function isIosSafari(inputs: InstallHintInputs) {
	const { userAgent } = inputs;

	return onIos(inputs) && SAFARI.test(userAgent) && !OTHER_IOS_BROWSER.test(userAgent);
}

export function shouldShowInstallHint(inputs: InstallHintInputs) {
	return isIosSafari(inputs) && !inputs.standalone && !inputs.dismissed;
}
