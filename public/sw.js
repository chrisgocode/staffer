const fallback = { title: "NC Staffing", body: "You have a new update.", url: "/", tag: "update" };

function readMessage(data) {
	try {
		return { ...fallback, ...data?.json() };
	} catch {
		return fallback;
	}
}

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
	const { title, body, url, tag } = readMessage(event.data);

	event.waitUntil(self.registration.showNotification(title, {
		body,
		tag,
		icon: "/icons/icon-192.png",
		badge: "/icons/icon-192.png",
		data: { url },
	}));
});

self.addEventListener("notificationclick", (event) => {
	event.notification.close();
	const target = new URL(event.notification.data?.url ?? "/", self.location.origin).href;

	event.waitUntil((async () => {
		const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
		const open = windows.find((client) => client.url.startsWith(self.location.origin));

		if (open) {
			await open.focus();
			await open.navigate(target);

			return;
		}

		await self.clients.openWindow(target);
	})());
});
