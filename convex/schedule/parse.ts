"use node";

import { v } from "convex/values";
import { PDFParse } from "pdf-parse";
import { internal } from "../_generated/api";
import { internalAction } from "../_generated/server";

interface ClassSchedule {
	days: string;
	startTime: string;
	endTime: string;
	dates: string;
}

function isValidClassSchedule(
	classSchedule: Partial<ClassSchedule>,
): classSchedule is ClassSchedule {
	return (
		!!classSchedule.days &&
		classSchedule.days.trim() !== "" &&
		!!classSchedule.startTime &&
		classSchedule.startTime.trim() !== "" &&
		!!classSchedule.endTime &&
		classSchedule.endTime.trim() !== "" &&
		!!classSchedule.dates &&
		classSchedule.dates.trim() !== ""
	);
}

function parseScheduleText(text: string): ClassSchedule[] {
	const schedule: ClassSchedule[] = [];
	const lines = text.split("\n");
	let currentClass: Partial<ClassSchedule> = {};
	const warnings: string[] = [];

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i].trim();

		if (line === "") {
			continue;
		}

		// Days
		if (line.startsWith("Days:")) {
			if (Object.keys(currentClass).length > 0) {
				if (isValidClassSchedule(currentClass)) {
					schedule.push(currentClass);
				} else {
					const warning = `Skipping incomplete schedule entry: ${JSON.stringify(currentClass)}`;
					warnings.push(warning);
					console.warn(warning);
				}
			}

			// Start a new class
			currentClass = {};
			currentClass.days = line.replace("Days:", "").trim();
		}
		// Start time
		else if (line.startsWith("Start:")) {
			currentClass.startTime = line.replace("Start:", "").trim();
		}
		// End time
		else if (line.startsWith("End:")) {
			currentClass.endTime = line.replace("End:", "").trim();
		}
		// Dates
		else if (line.startsWith("Dates:")) {
			currentClass.dates = line.replace("Dates:", "").trim();
		}
	}

	if (Object.keys(currentClass).length > 0) {
		if (isValidClassSchedule(currentClass)) {
			schedule.push(currentClass);
		} else {
			const warning = `Skipping incomplete schedule entry: ${JSON.stringify(currentClass)}`;
			warnings.push(warning);
			console.warn(warning);
		}
	}

	if (warnings.length > 0) {
		console.warn(`Skipped ${warnings.length} incomplete schedule entries`);
	}

	return schedule;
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
		// An unreadable file is reported the same way as a PDF with no classes.
		let classSchedule: ClassSchedule[] = [];

		try {
			const file = await ctx.storage.get(args.storageId);

			if (file) {
				classSchedule = await parsePDF(new Uint8Array(await file.arrayBuffer()));
				console.info(`Parsed ${classSchedule.length} classes from schedule PDF`);
			}
		} catch (error) {
			console.error("Failed to parse schedule PDF:", error);
		}

		await ctx.runMutation(internal.schedule.schedule.finishScheduleUpload, {
			userId: args.userId,
			storageId: args.storageId,
			classSchedule,
		});

		return null;
	},
});
