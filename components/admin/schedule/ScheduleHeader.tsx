import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import type { ScheduleHeaderControl } from "@/lib/schedule-editor-view";

interface ScheduleHeaderProps {
	actions?: React.ReactNode;
	selectedSemester: string;
	semesters: string[];
	onSemesterChange: (semester: string) => void;
	note: string;
	controls: ScheduleHeaderControl[];
	isLocked: boolean;
}

export function ScheduleHeader({
	actions,
	selectedSemester,
	semesters,
	onSemesterChange,
	note,
	controls,
	isLocked,
}: ScheduleHeaderProps) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-4">
			<div className="flex w-full min-w-0 flex-wrap items-center gap-2">
				<div className="mr-auto">
					<h2 className="text-xl font-semibold text-foreground">Staff Schedule</h2>
					<p className="text-sm text-muted-foreground md:max-w-52 xl:max-w-60 2xl:max-w-none">
						{note}
					</p>
				</div>
				{controls.includes("semesterPicker") && (
					<Select
						value={selectedSemester}
						onValueChange={onSemesterChange}
						disabled={semesters.length === 0 || isLocked}
					>
						<SelectTrigger aria-label="Semester" className="w-full min-w-0 sm:w-44">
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
				{actions}
			</div>
		</div>
	);
}
