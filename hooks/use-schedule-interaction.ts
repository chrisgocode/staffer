import { useRef, useState } from "react";
import {
	idleInteraction,
	type ScheduleInteraction,
	type ScheduleInteractionAction,
	transition,
} from "@/lib/schedule-interaction";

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
