import { dateInNewYork } from "./read-only-schedule";
import type { Timeslot } from "./timeslots";

const clock = new Intl.DateTimeFormat("en-GB", {
	timeZone: "America/New_York",
	hour: "2-digit",
	minute: "2-digit",
	hourCycle: "h23",
});

export function newYorkMinute(date = new Date()) {
	return dateInNewYork(date) + "T" + clock.format(date);
}

function minutes(time: string) {
	const [hour, minute] = time.split(":").map(Number);

	return hour * 60 + minute;
}

function duration(total: number) {
	const hours = Math.floor(total / 60);
	const rest = total % 60;

	if (!hours) return rest + " min";

	return hours + "h" + (rest ? " " + rest + "m" : "");
}

export function workLabel(item: Timeslot & { date: string }, now: string) {
	const [today, time] = now.split("T");
	const days = (Date.parse(item.date) - Date.parse(today)) / 86400000;

	if (days === 1) return "Tomorrow";

	if (days > 1) return "In " + days + " days";
	const remaining = minutes(item.startTime) - minutes(time);

	if (remaining > 0) return "In " + duration(remaining);

	return "Now · " + duration(minutes(item.endTime) - minutes(time)) + " left";
}
