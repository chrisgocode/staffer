import { useEffect, useState } from "react";

export function usePointerPressed() {
	const [pressed, setPressed] = useState(false);

	useEffect(() => {
		const press = () => setPressed(true);
		const release = () => setTimeout(() => setPressed(false));

		window.addEventListener("pointerdown", press, true);
		window.addEventListener("mouseup", release);
		window.addEventListener("touchend", release);
		window.addEventListener("touchcancel", release);

		return () => {
			window.removeEventListener("pointerdown", press, true);
			window.removeEventListener("mouseup", release);
			window.removeEventListener("touchend", release);
			window.removeEventListener("touchcancel", release);
		};
	}, []);

	return pressed;
}
