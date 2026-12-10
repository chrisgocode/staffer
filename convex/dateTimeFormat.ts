import { ConvexError } from "convex/values";

const ZERO_PADDED_24_HOUR_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function assertTime(time: string) {
	if (!ZERO_PADDED_24_HOUR_TIME.test(time)) {
		throw new ConvexError(`Invalid time: ${time}. Expected HH:MM.`);
	}
}

export function assertDate(date: string) {
	const match = DATE.exec(date);
	const [year, month, day] = (match?.slice(1) ?? []).map(Number);
	const parsed = new Date(Date.UTC(year, month - 1, day));

	if (
		!match ||
		parsed.getUTCFullYear() !== year ||
		parsed.getUTCMonth() !== month - 1 ||
		parsed.getUTCDate() !== day
	) {
		throw new ConvexError(`Invalid date: ${date}. Expected YYYY-MM-DD.`);
	}
}
