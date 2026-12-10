import { setSystemTime } from "bun:test";

const NEW_YORK_TIME = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) New York$/;

const HOUR = 60 * 60 * 1000;

const DAYLIGHT_THEN_STANDARD_OFFSETS = [4 * HOUR, 5 * HOUR];

export function setNewYorkTime(wallClock: `${string} New York`) {
	const match = NEW_YORK_TIME.exec(wallClock);

	if (!match) {
		throw new Error(`Expected "YYYY-MM-DD HH:MM New York", got "${wallClock}"`);
	}

	const [, date, time] = match;
	const wallAsUtc = Date.parse(`${date}T${time}:00Z`);

	for (const offset of DAYLIGHT_THEN_STANDARD_OFFSETS) {
		const instant = new Date(wallAsUtc + offset);

		const [instantDate, instantTime] = instant
			.toLocaleString("sv-SE", { timeZone: "America/New_York", hour12: false })
			.split(" ");

		if (instantDate === date && instantTime?.slice(0, 5) === time) {
			setSystemTime(instant);

			return;
		}
	}

	throw new Error(`${date} ${time} does not exist in New York`);
}
