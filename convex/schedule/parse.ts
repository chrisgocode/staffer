"use node";

import { v } from "convex/values";
import { PDFParse } from "pdf-parse";
import { internal } from "../_generated/api";
import { internalAction } from "../_generated/server";
import { reportError } from "../errorTracking";

interface ClassSchedule {
	days: string;
	startTime: string;
	endTime: string;
	dates: string;
}

const LABELLED_FIELDS = [
	["Days:", "days"],
	["Start:", "startTime"],
	["End:", "endTime"],
	["Dates:", "dates"],
] as const;

function isValidClassSchedule(
	classSchedule: Partial<ClassSchedule>,
): classSchedule is ClassSchedule {
	const { days, startTime, endTime, dates } = classSchedule;

	return [days, startTime, endTime, dates].every(
		(field) => field !== undefined && field.trim() !== "",
	);
}

function parseScheduleText(text: string): ClassSchedule[] {
	const entries: Partial<ClassSchedule>[] = [{}];

	for (const rawLine of text.split("\n")) {
		const line = rawLine.trim();
		const labelled = LABELLED_FIELDS.find(([label]) => line.startsWith(label));

		if (!labelled) continue;
		const [label, field] = labelled;

		if (field === "days") entries.push({});
		entries[entries.length - 1][field] = line.slice(label.length).trim();
	}

	const startedEntries = entries.filter(
		(entry) => Object.keys(entry).length > 0,
	);

	const incompleteEntries = startedEntries.filter(
		(entry) => !isValidClassSchedule(entry),
	);

	for (const entry of incompleteEntries) {
		console.warn(
			`Skipping incomplete schedule entry: ${JSON.stringify(entry)}`,
		);
	}

	if (incompleteEntries.length > 0) {
		console.warn(
			`Skipped ${incompleteEntries.length} incomplete schedule entries`,
		);
	}

	return startedEntries.filter(isValidClassSchedule);
}

export async function parsePDF(data: Uint8Array): Promise<ClassSchedule[]> {
	const parser = new PDFParse({ data });
	const scheduleText = await parser.getText();

	return parseScheduleText(scheduleText.text);
}

export const parseSchedulePDF = internalAction({
	args: {
		userId: v.id("users"),
		storageId: v.id("_storage"),
	},
	returns: v.null(),
	handler: async (ctx, args) => {
		let classSchedule: ClassSchedule[] = [];

		try {
			const file = await ctx.storage.get(args.storageId);

			if (file) {
				classSchedule = await parsePDF(new Uint8Array(await file.arrayBuffer()));
				console.info(`Parsed ${classSchedule.length} classes from schedule PDF`);
			}
		} catch (error) {
			console.error("Failed to parse schedule PDF:", error);
			await reportError(ctx, error, args.userId);
		}

		await ctx.runMutation(internal.schedule.schedule.finishScheduleUpload, {
			userId: args.userId,
			storageId: args.storageId,
			classSchedule,
		});

		return null;
	},
});
