# Toasts only when the result is out of view

Confirm an action where the person is already looking. Use a toast only when that isn't possible.

A toast is right when at least one of these is true:

- **The result leaves the screen.** A row is removed, a sheet closes or the page changes. Examples: approving or rejecting on Today, revoking access, deleting a shift or an event, publishing a schedule and creating an event.
- **The toast offers Undo.** When an action can be reversed, put Undo in the toast. Examples: rejecting a signup, deleting a shift, revoking access and a new signup.
- **A background action fails and there is no control to attach the error to.** Examples: an autosave, a drag on the schedule grid and skipping a checklist step.

Everything else gets feedback in place:

- **The control changes for about 2 seconds.** Examples: Copy link becomes "Copied" with a check, and New link becomes "New link made". Use `useAcknowledgement`.
- **Persistent status text stays on screen while it matters.** Examples: "All changes saved" and "Your old link stopped working".
- **Errors appear next to the field or form with `role="alert"`.** Examples: a wrong file type, a failed name save and an invalid event form.
- **No message is needed when the change itself is visible.** Examples: a checkbox that stays ticked, a role menu showing the new role, an uploaded file appearing and a page number field snapping back.

## Why

- **Missed messages:** toasts appear away from what the person touched and then disappear. People using screen magnifiers often never see them. On phones they cover the bottom navigation.
- **Problems the person must fix:** these need to stay visible until they are fixed, and a timed message doesn't.
- **Duplicates:** a toast saying what the screen already shows is just noise.

Sources: GitHub Primer ("Accessible notifications and messages"), Red Hat Design System (alert accessibility), Nielsen Norman Group ("Indicators, Validations, and Notifications"), Carbon (notification usage) and Material 3 (snackbars).

## Consequences

Toasts sit above the phone tab bar and use the surface color, so they are never see-through. A new toast needs a reason from the list above.
