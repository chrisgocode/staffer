export function formatDate(dateStr: string) {
	const [year, month, day] = dateStr.split("-").map(Number);
	const date = new Date(year, month - 1, day);

	return date.toLocaleDateString("en-US", {
		weekday: "long",
		year: "numeric",
		month: "long",
		day: "numeric",
	});
}

export function formatTime(time: string) {
	const [hours, minutes] = time.split(":");
	const hour = Number.parseInt(hours);
	const ampm = hour >= 12 ? "PM" : "AM";
	const displayHour = hour % 12 || 12;

	return `${displayHour}:${minutes} ${ampm}`;
}

export function formatTimeRange(startTime: string, endTime: string) {
	return `${formatTime(startTime)} – ${formatTime(endTime)}`;
}

export function parseLocalDate(dateStr: string) {
	const [y, m, d] = dateStr.split("-").map((v) => Number.parseInt(v));

	return new Date(y, (m || 1) - 1, d || 1);
}
