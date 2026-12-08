import { useRef, useState } from "react";
import {
	idleInteraction,
	type ScheduleInteraction,
	type ScheduleInteractionAction,
	transition,
} from "@/lib/schedule-interaction";

/**
 * Holds the one pointer interaction on the schedule grid. `getInteraction`
 * returns the newest state even before React re-renders, which the resize
 * `mouseup` listener needs.
 */
export function useScheduleInteraction() {
	const [interaction, setInteraction] =
		useState<ScheduleInteraction>(idleInteraction);

	const latest = useRef(interaction);

	const dispatch = (action: ScheduleInteractionAction) => {
		latest.current = transition(latest.current, action);
		setInteraction(latest.current);
	};

	const getInteraction = () => latest.current;

	return { interaction, dispatch, getInteraction };
}

export type ScheduleInteractionStore = ReturnType<
	typeof useScheduleInteraction
>;
