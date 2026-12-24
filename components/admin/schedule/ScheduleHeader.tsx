import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import type { ScheduleHeaderControl } from "@/lib/schedule-editor-view";

interface ScheduleHeaderProps {
	actions?: React.ReactElement;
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
				<div className={actions ? "mr-auto md:sr-only" : "mr-auto"}>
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
						<SelectTrigger
							aria-label="Semester"
							className={
								actions
									? "w-full min-w-0 md:mr-auto md:w-fit md:max-w-[45%] md:border-transparent md:bg-transparent md:px-1 md:text-lg md:font-semibold md:shadow-none md:hover:bg-muted md:dark:bg-transparent"
									: "w-full min-w-0 sm:w-44"
							}
						>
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
