import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CoverageOptions, type useCoverageStrip } from "./CoverageStrip";
import { Maximize, Minimize, SlidersHorizontal } from "lucide-react";
import { WEEKDAYS } from "@/lib/people-view";
import { formatTime } from "@/lib/date-utils";
import { cn } from "@/lib/utils";

type View = "Week" | "People" | "Day" | "Coverage";

export function useWorkspace(phone: boolean) {
	const [fullscreen, setFullscreen] = useState(false);
	const [choice, choose] = useState<View>("Week");
	const view = phone && choice === "Week" ? "People" : choice;
	const [laneDay, setDay] = useState(0);
	const [laneFocus, setFocus] = useState<{ day: number; time: string; note: string } | null>(null);

	function setLaneDay(day: number) {
		setFocus(null);
		setDay(day);
	}

	function openDay(day: number) {
		setLaneDay(day);
		choose("Day");
	}

	function pickCoverage(day: number, time: string, count: number) {
		const when = WEEKDAYS[day] + " at " + formatTime(time);
		openDay(day);
		setFocus({
			day,
			time,
			note: count === 0 ? "No one is scheduled " + when : count + " scheduled " + when,
		});
	}

	const views: View[] = phone
		? ["People", "Day", "Coverage"]
		: ["Week", "Day", "People", "Coverage"];

	return {
		fullscreen,
		setFullscreen,
		view,
		views,
		openDay,
		laneDay,
		setLaneDay,
		laneFocus,
		pickCoverage,
		change: (next: View) => {
			setFocus(null);
			choose(next);
		},
	};
}

export function WorkspaceToolbar({
	strip,
	workspace,
	collapsed,
	toggle,
}: {
	workspace: ReturnType<typeof useWorkspace>;
	collapsed: boolean;
	strip: ReturnType<typeof useCoverageStrip>;
	toggle: () => void;
}) {
	const [open, setOpen] = useState(false);

	function toggleFullscreen() {
		setOpen(false);
		workspace.setFullscreen(!workspace.fullscreen);
	}

	return (
		<>
			<ViewPicker workspace={workspace} desktop />
			{(workspace.fullscreen || workspace.view !== "Week") && (
				<Button
					variant="ghost"
					size="icon"
					className="hidden md:flex"
					aria-label={workspace.fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
					title={workspace.fullscreen ? "Exit fullscreen (Esc)" : "Enter fullscreen"}
					onClick={toggleFullscreen}
				>
					{workspace.fullscreen ? <Minimize /> : <Maximize />}
				</Button>
			)}
			{workspace.view === "Week" && (
				<Popover open={open} onOpenChange={setOpen}>
					<PopoverTrigger asChild>
						<Button
							variant="ghost"
							size="icon"
							aria-label="Schedule options"
							title="Schedule options"
							className="hidden md:flex text-muted-foreground data-[state=open]:bg-muted"
						>
							<SlidersHorizontal />
						</Button>
					</PopoverTrigger>
					<PopoverContent
						align="end"
						aria-label="Schedule options"
						className="max-h-[var(--radix-popover-content-available-height)] overflow-y-auto text-sm"
					>
						<label className="flex items-center gap-3 py-2 cursor-pointer">
							<input
								className="size-4 accent-primary"
								type="checkbox"
								checked={!collapsed}
								onChange={toggle}
							/>
							Show staff
						</label>
						<CoverageOptions strip={strip} />
						{!workspace.fullscreen && (
							<Button
								variant="ghost"
								className="w-full justify-start px-0 gap-3"
								onClick={toggleFullscreen}
							>
								<Maximize />
								Enter fullscreen
							</Button>
						)}
						<dl className="mt-2 grid grid-cols-[1fr_auto] gap-2 border-t pt-3 text-xs text-muted-foreground">
							<dt>Copy shift</dt>
							<dd>Alt + drag</dd>
							<dt>Undo</dt>
							<dd>Ctrl/⌘ + Z</dd>
							<dt>Cancel</dt>
							<dd>Esc</dd>
						</dl>
					</PopoverContent>
				</Popover>
			)}
		</>
	);
}

export function ViewPicker({
	workspace,
	desktop = false,
}: {
	workspace: ReturnType<typeof useWorkspace>;
	desktop?: boolean;
}) {
	return (
		<fieldset
			aria-label="Editor view"
			className={cn(
				desktop
					? "hidden md:flex gap-1"
					: "grid w-full grid-flow-col auto-cols-fr gap-1 rounded-lg bg-muted p-1 sticky top-14 z-10 md:hidden",
			)}
		>
			{workspace.views.map((view) => (
				<button
					key={view}
					type="button"
					aria-pressed={workspace.view === view}
					onClick={() => workspace.change(view)}
					className={cn(
						"min-h-11 px-2 text-sm font-medium text-muted-foreground focus-visible:outline-primary",
						desktop
							? "border-b-2 border-transparent hover:text-foreground aria-pressed:text-primary aria-pressed:border-primary"
							: "rounded-md aria-pressed:text-foreground aria-pressed:bg-surface aria-pressed:shadow-sm",
					)}
				>
					{view}
				</button>
			))}
		</fieldset>
	);
}
