# FullCalendar draws the desktop schedule

The desktop Week and Day editors run on FullCalendar's free time grid. It owns drawing, dragging, resizing and dropping from the staff list. Our code owns the draft: every gesture is reverted in FullCalendar and applied through `placeShift` in `lib/shift-placement.ts`, which checks overlaps and class times. The phone keeps its own views.

- **Columns are not dates.** Each column is a day of a fixed reference week. It stands for a weekday in Week and for a student in Day. FullCalendar's student columns need the paid Premium package, so we don't use them.
- **Options never change after mounting.** Changing any option during a drag makes FullCalendar treat the drop as landing on another calendar, and the shift disappears. Handlers read the latest props from a ref, and labels read them from context.
- **Shifts and Day columns are frozen while a pointer is down.** FullCalendar reports a drop on a timer after the pointer is released. Replacing its shifts before then leaves a duplicate behind, so updates wait for that timer. A student joining or leaving mid-drag would otherwise move the columns under the pointer.
- **Rows are 15 minutes, the same as a snap.** With 30-minute rows, FullCalendar measures a drag from the middle of the row, and a sideways move can add 15 minutes.

## Why

- **The custom grid kept failing at basics.** Drawing, touch, scrolling and edge cases in our own pointer code cost more than the features built on top of it.
- **The rules stay ours.** Conflict checks, undo, autosave and publishing don't depend on the library, so it can be replaced without touching them.
