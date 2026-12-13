"use client";

import { useAction, useMutation, useQuery } from "convex/react";
import { Bell, BellOff, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/convex/_generated/api";

type Device = { registration: ServiceWorkerRegistration; subscription: PushSubscription | null };

const standalone = () => matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true);

function keyBytes(base64url: string) {
	const raw = atob(base64url.replaceAll("-", "+").replaceAll("_", "/"));

	return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

function saved(subscription: PushSubscription) {
	const { endpoint, keys } = subscription.toJSON();

	return { endpoint: endpoint ?? "", keys: { p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "" } };
}

function useDevice() {
	const [device, setDevice] = useState<Device | null>(null);
	const [problem, setProblem] = useState("");
	const subscribe = useMutation(api.push.subscribe);

	const supported = "serviceWorker" in navigator && "PushManager" in window;

	useEffect(() => {
		if (!supported) return;

		navigator.serviceWorker.register("/sw.js").then(async (registration) => {
			const subscription = await registration.pushManager.getSubscription();

			if (subscription) await subscribe(saved(subscription));

			setDevice({ registration, subscription });
		}).catch(() => setProblem("Couldn't start notifications on this device."));
	}, [subscribe, supported]);

	const unsupported = standalone() ? "This browser can't receive notifications." : "Add NC Staffing to your Home Screen, then open it from there to turn on notifications.";

	return { device, setDevice, problem: supported ? problem : unsupported, setProblem };
}

export function NotificationsSection() {
	const { device, setDevice, problem, setProblem } = useDevice();
	const key = useQuery(api.push.publicKey);
	const ensureKeys = useAction(api.pushNode.ensureKeys);
	const subscribe = useMutation(api.push.subscribe);
	const unsubscribe = useMutation(api.push.unsubscribe);
	const sendTest = useMutation(api.push.sendTest);
	const [sent, setSent] = useState(false);

	useEffect(() => {
		if (key === null) void ensureKeys();
	}, [key, ensureKeys]);

	const turnOn = async () => {
		if (!device || !key) return;

		try {
			const subscription = await device.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });

			await subscribe(saved(subscription));
			setDevice({ ...device, subscription });
			setProblem("");
		} catch (error) {
			setProblem(Notification.permission === "denied"
				? "Notifications are blocked. Turn them on for NC Staffing in your phone's Settings."
				: `Couldn't turn on notifications: ${error instanceof Error ? error.message : "unknown error"}`);
		}
	};

	const turnOff = async () => {
		if (!device?.subscription) return;

		await unsubscribe({ endpoint: device.subscription.endpoint });
		await device.subscription.unsubscribe();
		setDevice({ ...device, subscription: null });
	};

	return (
		<div className="space-y-3 p-4">
			<p className="text-sm text-muted-foreground">Get a notification on this device when an admin approves your signup.</p>
			{device?.subscription ? (
				<div className="flex flex-wrap gap-2">
					<Button className="min-h-11" variant="outline" onClick={() => void sendTest().then(() => setSent(true))}>
						<Send aria-hidden />{sent ? "Test sent" : "Send a test"}
					</Button>
					<Button className="min-h-11" variant="ghost" onClick={() => void turnOff()}><BellOff aria-hidden />Turn off</Button>
				</div>
			) : (
				<Button className="min-h-11" disabled={!device || !key} onClick={() => void turnOn()}><Bell aria-hidden />Turn on notifications</Button>
			)}
			{problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
			{device && (
				<output className="block text-xs text-muted-foreground">
					{`Home Screen app: ${standalone() ? "yes" : "no"} · Permission: ${Notification.permission} · Push service: ${device.subscription ? new URL(device.subscription.endpoint).host : "none"}`}
				</output>
			)}
		</div>
	);
}
