export type InstallHintInputs = {
	userAgent: string;
	maxTouchPoints: number;
	standalone: boolean;
	dismissed: boolean;
};

const IOS_DEVICE = /iPhone|iPad|iPod/;
const SAFARI = /Version\/[\d.]+.*Safari\//;
const OTHER_IOS_BROWSER = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|DuckDuckGo/;

function isTouchMac({ userAgent, maxTouchPoints }: InstallHintInputs) {
	return userAgent.includes("Macintosh") && maxTouchPoints > 1;
}

function isIosSafari(inputs: InstallHintInputs) {
	const { userAgent } = inputs;
	const onIos = IOS_DEVICE.test(userAgent) || isTouchMac(inputs);

	return onIos && SAFARI.test(userAgent) && !OTHER_IOS_BROWSER.test(userAgent);
}

export function shouldShowInstallHint(inputs: InstallHintInputs) {
	return isIosSafari(inputs) && !inputs.standalone && !inputs.dismissed;
}
