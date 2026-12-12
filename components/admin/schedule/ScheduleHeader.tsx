import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import type { ScheduleHeaderControl } from "@/lib/schedule-editor-view";

interface ScheduleHeaderProps {
	selectedSemester: string;
	semesters: string[];
	onSemesterChange: (semester: string) => void;
	note: string;
	controls: ScheduleHeaderControl[];
	isLocked: boolean;
	onCopy: () => void;
}

export function ScheduleHeader({
	selectedSemester,
	semesters,
	onSemesterChange,
	note,
	controls,
	isLocked,
	onCopy,
}: ScheduleHeaderProps) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-4">
			<div className="flex flex-wrap items-center gap-4">
				<div>
					<h2 className="text-xl font-semibold text-foreground">
						Staff Schedule
					</h2>
					<p className="text-sm text-muted-foreground">{note}</p>
				</div>
				{controls.includes("semesterPicker") && (
					<Select
						value={selectedSemester}
						onValueChange={onSemesterChange}
						disabled={semesters.length === 0 || isLocked}
					>
						<SelectTrigger aria-label="Semester" className="w-[180px]">
							<SelectValue placeholder="Select semester" />
						</SelectTrigger>
						<SelectContent>
							{semesters.map((semester) => (
								<SelectItem key={semester} value={semester}>
									{semester}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				)}
			</div>
			<Button
				variant="outline"
				className="min-h-11"
				disabled={isLocked}
				onClick={onCopy}
			>
				<Copy className="h-4 w-4" />
				Copy from a semester
			</Button>
		</div>
	);
}
