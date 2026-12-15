import { useMutation, useQuery } from "convex/react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { api } from "@/convex/_generated/api";
import { onIos } from "@/lib/install-hint";
import { applicationServerKey, pushState, savedSubscription } from "@/lib/push-device";

type Device = {
	registration: ServiceWorkerRegistration;
	subscription: PushSubscription | null;
	permission: NotificationPermission;
};

const unchanging = () => () => undefined;

const INVITE_DISMISSED_KEY = "push-invite-dismissed";
const inviteListeners = new Set<() => void>();

function watchInvite(listener: () => void) {
	inviteListeners.add(listener);

	return () => {
		inviteListeners.delete(listener);
	};
}

function inviteDismissed() {
	try {
		return localStorage.getItem(INVITE_DISMISSED_KEY) === "true";
	} catch {
		return true;
	}
}

function dismissInvite() {
	try {
		localStorage.setItem(INVITE_DISMISSED_KEY, "true");
	} catch (error) {
		console.warn("Could not remember that the notifications invite was dismissed", error);
	}

	for (const listener of inviteListeners) listener();
}

function standalone() {
	return matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true);
}

function pushSupported() {
	return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function usePushDevice() {
	const key = useQuery(api.push.publicKey);
	const subscribe = useMutation(api.push.subscribe);
	const unsubscribe = useMutation(api.push.unsubscribe);
	const [device, setDevice] = useState<Device | null>(null);
	const [problem, setProblem] = useState("");

	const ios = useSyncExternalStore(unchanging, () => onIos(navigator), () => false);
	const installed = useSyncExternalStore(unchanging, standalone, () => false);
	const dismissed = useSyncExternalStore(watchInvite, inviteDismissed, () => true);

	useEffect(() => {
		if (!pushSupported()) return;

		navigator.serviceWorker.register("/sw.js").then(async (registration) => {
			const subscription = await registration.pushManager.getSubscription();
			const saved = subscription && savedSubscription(subscription.toJSON());

			if (saved) await subscribe(saved);

			setDevice({ registration, subscription, permission: Notification.permission });
		}).catch((cause: unknown) => console.warn("Could not start notifications on this device", cause));
	}, [subscribe]);

	const state = pushState({
		pushSupported: device !== null,
		ios,
		standalone: installed,
		permission: device?.permission ?? "default",
		subscribed: (device?.subscription ?? null) !== null,
		keyReady: key !== undefined && key !== null,
	});

	const turnOn = async () => {
		if (!device || key === undefined || key === null) return;

		dismissInvite();

		try {
			setProblem("");
			const subscription = await device.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationServerKey(key) });
			const saved = savedSubscription(subscription.toJSON());

			if (saved) await subscribe(saved);

			setDevice({ ...device, subscription, permission: Notification.permission });
		} catch {
			setDevice({ ...device, permission: Notification.permission });
			setProblem(Notification.permission === "denied" ? "" : "Couldn't turn on notifications. Try again.");
		}
	};

	const turnOff = async () => {
		if (!device?.subscription) return;

		await unsubscribe({ endpoint: device.subscription.endpoint });
		await device.subscription.unsubscribe();
		setDevice({ ...device, subscription: null });
	};

	return { state, problem, invited: state === "off" && !dismissed, dismissInvite, turnOn, turnOff };
}
