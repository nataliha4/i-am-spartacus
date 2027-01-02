# Product Backlog

Items raised for later design/implementation. Nothing here is scheduled —
see the ongoing conversation for what's actively being worked on.

## Settings screen

1. **"Do not track" for Weight.** Add a "Do not track" option next to
   Target Weight. When on, weight stops appearing anywhere it's currently
   shown: the Dashboard weigh-in card, History's chart and list filter, and
   the shared Family Stats chart. Logging a weight entry via Add Entry
   stays possible even with "do not track" on — it just isn't surfaced back
   automatically. (Whether a logged entry still shows in the Day Timeline
   while "do not track" is on needs to be settled at design time.)

2. **Rename "Hide the Fasting card" to "Do not track", and hide it
   everywhere.** Rename the existing Fasting checkbox to match Weight's
   wording, and extend its reach: today it only hides the Dashboard card
   and the shared Family Stats chart — it should also hide History's
   Fasting Duration chart and list filter button, consistent with Weight.

3. **Remove the confusing Fasting Goal explanatory note.** Delete the
   "Goal hours sets when '✅ Goal met' shows. Daily start time drives the
   'Next fast starts at...' prediction..." paragraph under the Fasting Goal
   card — it's unclear and goes unread.

4. **Target Weight card: read-only by default, editable on demand.**
   Collapse the card to a compact read-only summary (e.g. "Target: 65 kg"
   or "Not set") by default. Clicking it opens an editable form with its
   own independent Save, separate from Fasting Goal.

5. **Fasting Goal card: same read-only/edit-on-demand treatment as #4.**
   Own independent Save, separate from Target Weight.

6. **Recurring Pills: empty view by default, add on demand.** Instead of
   auto-showing the Add form when there are zero pills, show a collapsed
   empty state (styled like "Shared with me"'s empty state) with a
   "+ Add" affordance. Clicking it reveals the add form; saving returns to
   the (now populated) view list.

7. **Physical Activities: same empty-view/add-on-demand treatment as #6.**

8. **Account card: collapsed by default, expand on click.** The whole
   Account card (email, timezone, Sign Out, Delete Account, Privacy/Terms,
   Data Transfer) collapses behind its heading; clicking the heading
   expands it.

9. **Show the logged-in account's identity on every screen.** Raised while
   discussing #8: now that multiple Spartacus accounts are in play (e.g.
   managing both your own account and your mom's), it's hard to tell at a
   glance which account you're currently logged in as. Show the logged-in
   account's name/email somewhere persistent across every screen — distinct
   from the shared-Timeline header, which already shows the _viewed_
   owner's email, not the logged-in account's.

## Shared Timeline

10. **Let an editor mark a shared Timeline's Upcoming pill/activity as
    done.** On someone else's shared Timeline (e.g. Dad's), the "🔔
    Upcoming" card is read-only — its items aren't clickable at all, and
    checklist completion data is synced to viewers/editors read-only, never
    writable, through the shared commit route. For an account like Dad's,
    where he won't mark his own pills done himself, there's currently no
    way to complete it for him except logging into his account directly —
    which defeats the point of Family Sharing for this. Needs a way for an
    editor to mark a shared Timeline's upcoming item done (or skipped) from
    that Timeline itself.

## Settings screen (continued)

11. **Remove the Target Weight "Do not track" explanatory note.** Delete
    the "Used automatically when you log your weight, and shown on the
    Dashboard." note under Target Weight's "Do not track" checkbox — same
    treatment as #3's removal of the Fasting Goal note.

## Plan for the Day

12. **Plan tab shows a blank screen when an account has no recurring
    items yet.** Viewing someone else's account (e.g. Mom's, freshly
    created with no recurring pills/activities set up yet) and opening the
    Plan for the Day tab currently renders nothing at all below the tabs.
    Should show an explanatory empty state instead, e.g. "No recurring
    activities scheduled for today."

## Sleep tracking

13. **Deep sleep and REM sleep should also be hours+minutes input, not
    decimal hours.** Raised while discussing the Total sleep hours/minutes
    fix: real sleep-tracker apps report Deep and REM sleep in
    hours-and-minutes too (e.g. "Deep 56 min", "REM 1h 9m"), not decimal
    hours like "0.9h". Extend the same hours/minutes split already done for
    Total sleep to the Deep sleep and REM sleep fields, everywhere they
    appear (Add Entry, Timeline edit, shared-Timeline editor entry form).

14. **Sleep entry form: fix the ugly layout after #13.** The "Deep sleep —
    hours (optional)" / "REM sleep — hours (optional)" labels are too long
    for the two-column layout on phone width — they wrap to two lines and
    push that column's input down, misaligning it with the "Minutes"
    column next to it. Restructure each sleep duration (Total/Deep/REM) as
    a full-width category label ("Deep sleep (optional)") followed by a
    two-column "Hours"/"Minutes" row with short labels, consistently
    across Add Entry, Timeline edit, and the shared-Timeline editor entry
    form.

## Shared Timeline (continued)

15. **"Plan for Today" checklist on a shared Timeline.** Agreed design
    (mockup Option 2): the "Plan" tab on someone else's shared Timeline
    (e.g. Dad's) gains a real today's-checklist section at the top —
    every recurring item due today, any order, with the same Confirm/Skip
    panel already used by the Upcoming card — above the existing
    recurring-schedule management (add/edit/delete), which stays
    unchanged. Not yet built.

## Fasting

16. **An active (in-progress) fast's "Fast started" row in the Day
    Timeline isn't clickable to edit.** Every other Day Timeline entry,
    including a completed fast's "Fast ended" row, opens an inline edit
    panel on click. The "Fast started" row for a fast that's still
    running is click-dead (it's a display-only milestone with no entry
    attached) — the only way to correct its start time today is the
    separate "Edit start time" link inside the Fasting card higher up the
    page. Make the Day Timeline row itself editable, consistent with
    every other entry.

## Add Entry

17. **No way to set a time when adding an entry for today — only after
    saving and editing.** Every "Add Entry" category (Food raised this,
    but the same pattern is in all of them: Symptom, Food, Pills, Gym,
    Medical, Blood Pressure, Sleep) hides its Time field whenever you're
    adding to today, silently stamping "now" instead — the field only
    appears when you've navigated to a different date first. To log
    something for a different time today, you currently have to save,
    then find and edit the entry. Needs the Time field available at
    creation for today too, not just on other dates. (Date is already
    chosen via the existing top-of-page date navigation before adding —
    worth confirming whether that's sufficient or a date field inside the
    form itself is also wanted.)

## Settings screen (continued 2)

18. **"Do not track" for Blood Pressure and Sleep.** Same treatment as
    #1/#2 (Weight/Fasting): a "Do not track" checkbox for Blood Pressure
    and for Sleep, each hiding that category everywhere it currently
    surfaces automatically — the Dashboard card (if any), History's chart
    and list filter, and the shared Family Stats chart (currently shows
    "No blood pressure/sleep entries in this date range yet." instead of
    hiding the card entirely, unlike Weight/Fasting). Logging an entry via
    Add Entry stays possible even with "do not track" on.

19. **Remove the editable "Target" field from weight add/edit forms;
    show it read-only instead.** Applies everywhere: own account's
    Timeline edit form and the shared-Timeline editor entry form both
    currently show an editable "Target (lbs, optional)" input,
    independent of the account's actual Target Weight setting — on the
    shared Timeline it isn't even pre-filled from the owner's real
    target, so it's easy to end up with a per-entry target that
    disagrees with Settings. Replace it with a read-only display: the
    current target weight if set, or "Target weight not set." Decided
    (mockup Option B): the History/Stats "Target" chart line always shows
    today's Settings value too — simpler than per-entry historical
    snapshots, even though it means the line doesn't reflect what the
    target used to be on older entries. Entries stop storing/reading
    their own `target` snapshot entirely.

## Sleep tracking (continued)

20. **Sleep Duration chart: switch to stacked bars.** Currently Total
    sleep renders as a bar and Deep/REM sleep render as separate line
    series sharing the same axis — they read as disconnected from the
    bar instead of as part of it. Switch to a stacked bar: Deep + REM as
    colored segments at the bottom, with the remainder up to Total shown
    as a neutral "other sleep" segment, so the bar's full height still
    equals Total and Deep/REM visibly make up part of it (closer to how
    real sleep-tracker apps show this). A night with no Deep/REM logged
    just shows a plain, unstacked bar, same as today. No mockup needed —
    approved directly from description.

21. **Sleep Duration chart: hovering/tapping any segment of a bar should
    show all its values, not just that segment's.** Raised after #20
    shipped: a tiny Deep Sleep sliver is hard to hit precisely, and the
    default per-segment tooltip only shows the one value under the
    cursor. Switch the tooltip to show every dataset at that date/bar
    together (Deep, REM, Other, plus a computed Total), whichever segment
    is clicked — same `mode: "index"` pattern already used by another
    stacked chart in this codebase.

## Plan for the Day (continued)

22. **Confirming a recurring pill/activity from the Plan tab (own account)
    or the Dashboard's Upcoming card always logs it under the currently
    viewed date, with no way to pick a different one.** Raised when a
    weekly vitamin was missed one day and the owner wanted to confirm it
    "today" instead of backdating it to the day it was actually due (or
    vice versa). Every other add/edit form already has its own Date field
    independent of the top-of-page date nav (#12) — the recurring
    confirm panel is the one place left without it. Add a Date field to
    that panel (defaulting to the date currently being viewed, not
    editable past today), used only for the Confirm action; "Mark as
    Skipped" keeps using the viewed date, since skipping is inherently
    about the day it was due.

23. **Plan checklists: done items should show the time they were actually
    taken, not the scheduled time.** Raised on Dad's shared "📋 Plan for
    Today" list. Pending items keep showing the scheduled time; skipped
    items keep "Skipped". Logged entries don't store which schedule they
    came from, so the actual time comes from that day's log with the same
    name (pill name / activity), falling back to the scheduled time if no
    matching log is found (e.g. it was renamed or deleted).

## History

24. **History list: search by name, and edit any entry in place.** Raised
    for Dad's shared Timeline, wanted for the own account too. Add a Search
    box (matches an entry's name and notes, combined with the existing type
    and date-range filters). Tapping a row opens the usual edit form right
    in the list — Save / Cancel / Delete — and stays in the list instead of
    jumping to that day's Dashboard. Dad's shared Stats tab gains the same
    List / Charts switch and search; editing there is available to editors
    only (fasting excepted, as on the shared Timeline).

## Weight

25. **Weight Trend chart: ☀️ mornings / 🌒 evenings / 🌓 both.** The chart
    plotted one reading per day (the latest), mixing evening and morning
    weights. A three-way switch on the chart (own History and the shared
    Stats tab) picks mornings (readings before noon; the earliest if
    several), evenings (noon or later; the latest if several), or both as
    two lines in their own colors. Untimed readings can't be placed and are
    left off. Defaults to mornings and remembers the last pick on each
    device. Right after logging a weight, the chart opens on the half the
    new reading belongs to, for that visit only (the saved pick is kept).
    Also removes the old per-entry "Target: …" lines from weight
    rows, left over from before #19. Mockup agreed before building.

26. **Add Entry: a ⚖️ Weight tile.** Logging an extra (e.g. evening) weight
    meant finding the small "+ Log another entry" link on the Weight card;
    every other kind of entry lives under Add Entry, which is where a new
    user would look. The tile takes a weight (in the account's unit) and a
    time (defaults to now, editable), on the date shown at the top like the
    other tiles. Saving jumps to the Weight chart on that reading's half of
    the day. The Weight card's quick log stays, and the tile stays visible
    with weight set to "Do not track".

## Dashboard

27. **Move "Today's Plan Completion" to the bottom of the Dashboard.** It
    sat between the Weight card and Upcoming; it now comes last, after the
    Day Timeline, so the day's actionable cards (Upcoming, Add Entry) come
    first.

28. **Move the Weight card down once the day's weigh-in is done.** While
    the weigh-in is pending the card stays at the top of the Dashboard;
    once a weight is logged or the weigh-in is marked skipped for that day,
    it moves to just above "Today's Plan Completion" (after the Day
    Timeline). Undoing a skip moves it back up.

## Shared Timeline (continued 2)

29. **Day switcher on a shared Timeline's Plan checklist.** The "Plan for
    Today" checklist on someone else's shared Timeline (e.g. Dad's) gains
    ‹ › arrows to step to earlier days (not into the future), so a dose
    given yesterday can be confirmed or skipped right there instead of
    adding it today and editing its date in the Timeline. The viewed day is
    shared with that Timeline tab. On any day other than today the title
    reads "Plan for Dec 7" and a yellow banner says it is not today, that
    anything confirmed or skipped is saved to that day, and offers "Back to
    today". On a past day the confirm time defaults to the scheduled time
    instead of now.

## App updates

30. **"What's new" in the update banner.** The yellow "An update is ready"
    banner lists, in plain language, what the waiting update adds: up to
    three lines, newest first, then "+N more". Each release publishes
    `whats-new.json` next to the app; the running version fetches it and
    shows only the notes newer than itself. A line is added to
    `src/client/whats-new.json` with every user-visible change; offline or
    behind-the-scenes updates show the plain banner as before. The release
    that adds this shows the old banner once, since the running version
    can't fetch notes yet.

## Fasting (continued)

31. **Bring back "Edit start time" on the Fasting card.** #16 made the
    Day Timeline's "Fast started" row editable but also removed the card's
    own link, which #16 never asked for. The link is back, centered under
    Elapsed / Goal Progress / Fast Ends: it opens the start date and time
    right in the card, with Save and Cancel. Both places share one save,
    and opening either closes the other.

## Shared Timeline (continued 3)

32. **Compact Timeline rows: "Added by" on tap, 12-hour times.** The grey
    "Added by …" line no longer shows under every entry, on a shared
    Timeline or on one's own Day Timeline. It appears at the top of the
    edit form when an entry is opened; where a row has no editor
    (view-only sharing, fasting rows) tapping the row shows and hides it.
    A shared Timeline's entry times now read "2:00 AM" instead of
    "02:00", matching the rest of the app.

## Fasting (continued 2)

33. **Compact Fasting card while a fast is running.** The card shows just
    "⏳ You're Fasting! · 16h 10m ›" and Stop Fast. Tapping the header
    opens Elapsed / Goal Progress / Fast Ends and Edit start time (› turns
    to ⌄); tapping again folds them away. It starts folded on each visit;
    Stop Fast still turns green once the goal is met.

34. **Date and Time fields stuck out of edit forms on phones.** The two
    pickers sat in equal half-width columns narrower than the browser's
    date/time box. Every Date + Time pair (Add Entry, own and shared edit
    forms) now wraps to one per line when the form is too narrow, and stays
    side by side on wider screens.

35. **Stop Fast in the Fasting card's title row.** While a fast is
    running, Stop Fast sits on the right of "⏳ Fasting" (slightly smaller,
    still green once the goal is met) instead of on its own line, and the
    repeated ⏳ before "You're Fasting!" is gone, so the folded card is two
    lines. It hides while the start time is being edited, as before.

36. **Moving progress bar on the Fasting card.** Like the "You're Eating!"
    bar, a running fast shows its start time and goal time above a bar
    with an arrow at "now", moving as time passes, and "14h 30m in · 1h
    30m to go" beneath. Blue until the goal, then full and green with
    "… over". The elapsed time moved from the header into that line; the
    eating view is unchanged.

37. **Bigger elapsed time on the Fasting card.** The elapsed time is now a
    large bold number on the right of "You're Fasting!" (green once the
    goal is met), and the "… in · … to go / over" line under the bar is
    gone: the bar and its goal time say how far there is to go.

## Shared Timeline (continued 4)

38. **Un-skip and unmark on a shared Plan.** Done and skipped items on
    someone else's shared Plan couldn't be tapped. Now, for editors, as on
    one's own Plan: tapping a skipped item un-skips it straight away, and
    tapping a done item asks "Unmark …?" (Yes, Unmark / Cancel). It works
    on whichever day the ‹ › arrows show. Unmarking leaves the logged dose
    on the Timeline; view-only sharers still can't change anything.

## Add Entry (continued)

39. **"Gym" renamed to "Activity", with a 🤸 icon.** Matches the recurring
    "Activities" sections: the Add Entry tile (own and shared), its form
    ("Activity", "Log Activity"), the edit form and the History filter now
    say Activity, and 🤸 replaces 🏋️‍♀️ everywhere activities appear
    (Timeline, Plan, Upcoming, recurring lists). Stored data is unchanged.
    The shared Add Entry's Weight tile now uses ⚖️ like one's own, instead
    of 🎯 (the Plan icon).

## History (continued)

40. **Compact or Full History list, and open one entry to read it.** A
    Compact / Full switch above the List view (remembered on the device):
    Compact keeps one cut-off line per entry; Full wraps every entry's text
    and notes, e.g. for a screenshot. Tapping an entry opens it in place
    with its full text and a ✏️ Edit link (tap again to close); editing now
    goes through that link. Same on a shared History.

41. **Flaky request-body unit test.** Its timer could feed data into a
    fake request after the server had already cancelled it, throwing about
    one full unit run in ten. Late data is now dropped in the test.

## Fasting (continued 3)

42. **"Edit end time" on the eating view of the Fasting card.** Mirrors
    "Edit start time" during a fast: under the eating bar, it opens the
    last fast's end date and time in the card (Start Now hides meanwhile),
    with Save and Cancel. It won't accept a time in the future or before
    the fast started. Saving updates the fast, so "Last fast …h" and the
    bar recalculate. Shares the Day Timeline "Fast ended" row's save;
    opening either closes the other.

43. **Status as the Fasting card's title, details folded in both views.**
    "⏳ Fasting" is gone: the title is the status, "⏳ You're Fasting!" or
    "🍽️ You're Eating!", with Stop Fast / Start Fast (renamed from Start
    Now) on the right. Fasting shows the big elapsed time between the start
    and goal times above the bar. Eating shows just the bar; tapping the
    title opens "… in · … to go", "Last fast …h" and Edit end time. With no
    fast logged today, the eating view is unchanged apart from the title.

## Sleep tracking (continued 2)

44. **Dates only under the Sleep Duration bars.** The labels read "Dec 10"
    instead of "Dec 10, 11:56 AM", on one's own and a shared Stats tab. The
    tap pop-up still shows the date and time, which tells a nap apart from
    that night's sleep. The Blood Pressure chart keeps its times.

## Shared Timeline (continued 5)

45. **Add readings from a screenshot.** On someone else's shared Timeline,
    an editor's Add Entry has a "📷 From a screenshot" tile: pick or paste
    a picture (Mom's message, a monitor, a sleep app), and the Claude API
    reads every reading in it (all entry types). Nothing is saved until
    the editor reviews the list: each reading can be unticked or edited;
    one already logged that day starts unticked; one without a date goes
    on the day being viewed; a pill or activity that matches a planned one
    also ticks it off on the Plan (nearest scheduled time; changeable in
    Edit). The image is shrunk on the phone, never stored, rate-limited
    per editor, and the feature only appears when the server has an
    `ANTHROPIC_API_KEY`. Browser tests use canned readings.

## Fasting (continued 4)

46. **No second "Elapsed" in the opened Fasting card.** The big elapsed
    time already sits above the bar (with the start time at its left end),
    so the opened details drop their Elapsed column and show Goal Progress
    and Fast Ends. The eating view is unchanged.

## Plan (continued)

47. **Move one planned item to later, for that day only.** Tap a pending
    item on your Plan (or Dad's, as an editor) and choose 🕒 Move to later
    to pick a new time. The recurring schedule is untouched: only that day
    changes. The item re-sorts, shows "moved from" its usual time, and the
    Upcoming card and overdue colours follow the new time. Tapping a moved
    item offers "Back to" its usual time. Works on any day reached with
    ‹ ›; viewers see the move read-only.

48. **Recurring Meals.** Meals can be scheduled like pills: 🍽️ Recurring
    Meals in Settings (and on Dad's shared Plan tab, for editors), each
    with a name, a time, and daily or weekly repeats. They show on the Plan
    and in Upcoming; confirming one logs a Food entry named after the meal
    (with any notes) and ticks it off; skip, unmark and Move to later work
    as for pills. Not included yet: ticking meals off from a screenshot,
    any link to the Fasting card, or matching hand-logged Food entries.

49. **Move to later, to another day too — and from Upcoming.** 🕒 Move to
    later now asks for a date and a time (from the item's own day up to a
    week ahead), and is also in the Upcoming panel (yours and Dad's). Moved
    to another day, the item stays on its own day's Plan, greyed out with
    "→ moved to Tue, Dec 22 · 9:00 AM", and leaves Upcoming there; on the
    new day it shows at the new time with "moved from Mon, Dec 21", in the
    Plan and Upcoming. Confirming or skipping it there marks the original
    day's item (the entry is logged on the day it was done). "Back to"
    returns it to its own day and time. Dad's Plan tab doesn't step into
    future days, so his moved item appears there once its day arrives.

50. **One set of buttons at a time when moving.** Tapping 🕒 Move to later
    swaps the panel's confirm part (Date, Time, Notes, Confirm, Skip) for
    just the move fields with Move and Cancel side by side; Cancel goes
    back to the confirm part. Same on the Plan and Upcoming, yours and
    Dad's.

51. **Weight card moves to Stats once today's weigh-in is done.** Before
    weighing in, the Weight card stays near the top of the Dashboard as a
    reminder. Once today's weight is logged or skipped, it moves to 📊
    Stats, just above ⚖️ Weight Trend, instead of the bottom of the
    Dashboard; "+ Log another entry" and undoing a skip work there.

52. **Stats Filters folded by default.** The 🔍 Filters card on Stats
    starts collapsed, with one line saying what's shown ("Dec 14 – Dec 21",
    plus any picked types on the List, e.g. "· Pills, Food"). Tapping it
    opens From / To (and the Type buttons on the List). Search stays
    visible on the List even while folded; Reset filters still shows when
    anything differs from the default.

53. **Add Entry folded by default.** The ➕ Add Entry card on the Dashboard
    starts as one line; tapping it shows the tiles, and it folds back after
    an entry is saved or cancelled (the "not today" warning shows once it's
    open). On Dad's shared Timeline the tiles fold the same way, while
    📷 From a screenshot stays visible.

54. **Several screenshots read together.** 📷 From a screenshot now takes
    up to 5 pictures at once (pick several, paste more, remove with ✕, or
    "Add another"), then "Read N screenshots" sends them in one request so
    parts of one reading — total, deep and REM sleep from separate sleep-app
    screenshots — come back as a single entry to review. Large sets are
    shrunk further to fit. Filling in an existing entry from a later
    screenshot is a possible follow-up.

55. **Back from Dad's Timeline lands on the Dashboard.** "‹ Back to my
    Spartacus" now opens one's own 💪 Dashboard instead of the Family
    Sharing list.

56. **Day Timeline folded by default.** On the Dashboard the 🧾 Day
    Timeline starts as one line with a summary ("6 entries · latest: Home
    gym, 10:17 AM", or "Nothing logged yet"); tapping it opens the entries,
    and an entry being edited keeps it open. Logging something leaves it
    folded with the summary updated. Dad's shared Timeline is unchanged.

57. **Every Settings card folded by default.** Tracked Categories,
    Recurring Pills, Physical Activities and Recurring Meals now fold like
    Target Weight, Fasting Goal and Account, each to a one-line summary
    ("Not tracking: Blood Pressure, Sleep", "6 pills: Nail treatment,
    Magnesium, +4 more", "No recurring meals yet"). Tapping a card opens
    it as before.

58. **📔 Journal entries, and an optional "until" for Journal and Food.**
    A new Journal entry type covers anything that isn't one of the tracked
    readings (a remark, a phone call, a nap), with a time and an optional
    until time; it's on Add Entry (own and Dad's), the Day Timeline, the
    History filter and search, and editing. Food also takes an optional
    until for a meal that took a while; "last ate" counts from the end.
    Until must be after the start time (checked on the forms and the
    server). Screenshot import turns anything that isn't a reading into a
    Journal entry and picks up until times ("napped from 4 till 5 pm").

59. **Typical symptoms.** A 🤒 Typical Symptoms list (Settings for one's
    own; Dad's Plan tab for editors, read-only for viewers) offers those
    symptoms as one-tap choices in the Symptom form, with "＋ Something
    else" for free text and "☆ Add to typical symptoms" to save a new one.
    Stored as settings.typicalSymptoms; editors change it through a
    dedicated route that touches only that field. A per-symptom chart and
    the redesign of Dad's screens are planned separately.

60. **Colored symptom buttons and a round ＋.** Each typical symptom has
    its own soft color, chosen from its name so it's the same everywhere
    and every visit (form buttons and the Typical Symptoms lists); the
    selected one gets a stronger border and a ✓. "Something else" is now a
    round ＋ button (still announced as "Something else").

61. **📷 From a photo on one's own account (food only).** Add Entry on the
    Dashboard offers "From a photo": pick or snap up to 5 pictures of a
    meal and Claude names the dishes and main visible ingredients as Food
    entries to review, edit and add (no calories or portions). The time
    defaults to now, with a note to change it if eaten earlier. Uses
    POST /api/v1/screenshot with a food-only prompt; Dad's screenshot
    import is unchanged (its food guidance now covers plate photos too).
    The privacy page mentions photos from one's own account.

62. **Add a photo to a meal already logged; shorter photo notes.** An
    opened Food entry has "📷 Add from a photo": the food found is shown
    ("Add to this meal: Fresh raspberries") and, once confirmed, joins the
    end of the description and notes; for today's meal the until time moves
    to now when that's later. Saved with the meal's own Save. The photo
    reader's notes are now one short phrase, only for a genuinely unclear
    food, with no remarks about the photos themselves.

63. **Photo food goes straight into the meal.** "📷 Add from a photo" in an
    opened meal no longer asks to confirm with its own Add to meal / Cancel
    (two sets of buttons were confusing). The food goes straight into the
    form, with "📷 Added: … · Undo" (Undo shown while those fields are
    untouched); Save / Cancel / Delete are the only buttons.

64. **Slim top bar and bottom tabs.** The purple banner and the date row
    are one slim bar: 💪 (back to Home) and "‹ Today, Thu Dec 24 ›", where
    tapping the date opens the calendar and another day shows a Today
    button. "I AM SPARTACUS" and "Logged in as" go (the folded
    👤 Account card in Settings now shows the email). The tabs sit in a
    bar fixed at the bottom of the screen with short labels: Home, Stats,
    Plan, Family, Settings.

65. **Camera for food photos.** Android drops the camera from its picker
    when several photos may be picked, so food photos get two buttons:
    📸 Camera (opens the camera, one shot) and 🖼️ Gallery (pick up to 5).
    In Add Entry's "From a photo", in its tray (another shot or more
    photos), and in an opened meal's "Add from a photo". Dad's screenshot
    import stays gallery-only.

66. **Timeline entries fold.** On my own Day Timeline each entry shows its
    emoji, its name (up to two lines, then "…") and the time underneath,
    so a long time range no longer squeezes the name. Tapping an entry
    opens it for reading (whole name, notes, the ⏳/🥕 lines, "Added by")
    with an Edit button; tapping again folds it. One open at a time. Dad's
    shared Timeline is unchanged for now.

67. **A note for the screenshot reader.** The screenshot/photo tray has an
    optional "Note for the reader" (up to 200 characters), e.g. "They're in
    Florida time right now", sent with the pictures. The reader is also
    told the tracker's timezone (the owner's, from settings), so a note
    about another timezone converts times and dates. Dad's screenshot
    import and my own food photos; the privacy page mentions it.

68. **Add Entry folds after adding.** After an entry is added, from a
    form or from a photo, the Add Entry card folds to its title with a
    confirmation line under it ("✓ Food logged", "✓ Added 1 meal from the
    photo."), cleared when the card is opened again. My own Timeline;
    Dad's is unchanged for now.

69. **Today's Plan Completion folds.** On the Dashboard it starts folded
    to its title and "0% · 0 done · 10 skipped · 0 pending"; tapping opens
    the big percentage and bar (which still lead to the Plan tab).

70. **Food photos kept with their entries.** Photos added through Add
    Entry → "From a photo" and "Add from a photo" in an opened meal are kept
    as a smaller copy (about 1,000 px) with the food entry, in
    `tracking_entry_photos` (deleted with the entry or account; not in
    exports). Opening a 🍎 entry on the Timeline shows them; tapping one opens
    it full screen; the edit form can remove them. Photos read together go
    with every meal they became. Up to 10 per meal. Dad's screenshots aren't
    kept. Privacy page updated.

71. **Name in the top bar, date as a calendar.** The purple bar shows my
    first name (from the Google account) in the middle and, on the right,
    a little calendar with the day number between ‹ ›; tapping it opens the
    date picker. On another day the calendar turns orange and "Wed Dec 23
    · Back to today" shows under the name. On Dad's Timeline the bar is
    teal and shows his first name (Leo).

72. **Apples on the eating bar.** While eating, the Fasting card's bar has
    a 🍎 above it for each meal logged in this eating window, at its time;
    a meal with an "until" gets a thin red line under the bar. Meals close
    together share one apple with a count. Tapping an apple shows what and
    when ("Matcha latte, steamed milk · 11:35 AM").

73. **Plan Completion moves to the Plan screen.** The card leaves the
    Dashboard and sits at the top of the Plan tab, open by default (tap the
    title to fold it to one line). On another day it's titled "Plan
    Completion".

74. **Upcoming links to the Plan.** The Dashboard's Upcoming card ends with
    "See plan for today ›" (opens the Plan screen). Once everything is done
    or skipped it stays as one line, "🔔 Nothing else planned today · See
    plan ›", instead of disappearing; with nothing planned at all it's
    hidden. A step towards dropping the Plan tab (also needs links from
    Stats and Settings, and "‹ Home" on Plan).

75. **Add entry inside the Day Timeline; photos inside the Food form.** The
    separate Add Entry card is gone: the Day Timeline card has "➕ Add
    entry" (folded or open, and on an empty day), which opens the tiles in
    the card with a Close button. After adding, they close and "✓ Food
    logged" shows under the summary. The Food form has "📷 Fill in from a
    photo" (Camera / Gallery), which fills in what was eaten and notes like
    "Add from a photo" does in an opened meal (with Undo); the photos are
    kept with the meal on Log Food. The separate "From a photo" tile, its
    review step and its reader note are gone for my own account (Dad's
    screenshot import keeps them; ScreenshotImport's food mode is now
    unused and can be removed).

76. **Time since last meal on the Timeline.** Today, the Day Timeline's
    summary reads "🍎 1h 25m since last meal · 4 entries" (folded or
    open), counting from the last meal's until, or its start without one,
    including last night's; it updates every minute. Other days keep "N
    entries · latest: …"; with no meals logged it's the plain summary.

77. **The last eating window while fasting.** Opening the fasting card's
    details ("You're Fasting ›") shows the eating window that just ended
    (previous fast's end to this fast's start) as a thin bar with small
    apples and red until-lines, "Eating window 9:26 AM – 4:45 PM · 3
    meals"; tapping an apple shows the meal. Hidden while the details are
    closed.

78. **Skip all remaining.** On the Plan screen, "Skip all remaining" (shown
    with two or more open items) asks "Skip the 9 items left today?",
    then skips every item not done, skipped or moved away, in one save;
    "Skipped 9 items · Undo" puts them back. Tapping a skipped item still
    un-skips just that one. Idea for later: a travel mode skipping
    everything through a chosen date.

79. **What a symptom relates to.** Each typical symptom can relate to 🍎
    Food, 🤸 Activity and/or 💊 Pills (Settings → Typical Symptoms; saved
    as settings.symptomLinks by lower-cased name; unset means Food, as
    before). The Symptom form shows the same chips, preset from the
    symptom and changeable for that entry. The context lines added to the
    notes follow the choice: ⌛ fasting and 🥕 meals for Food, 🤸 recent
    activities, 💊 recent pills, or none. "Ago" reads in minutes under an
    hour ("35m ago") and counts from a meal's until. Dad's typical symptoms
    keep no relations for now. Later: a per-symptom chart in Stats using
    these relations.

80. **Typical symptoms as one compact list.** In Settings each symptom is
    one row (its color as the border) with icon-only 🍎 🤸 💊 toggles and ✕,
    instead of chips plus a second list with labelled buttons that wrapped.
    Dad's list keeps its chips (no relations there yet).

81. **Timezone change in slate grey.** The 🌐 "Timezone changed" card on the
    Timeline is shaded slate grey instead of fasting's green. (Noticed:
    its Edit button goes down the fasting-milestone path, which expects a
    running fast; worth fixing separately.) It's logged when the saved
    timezone differs from the device's, which then becomes the setting.

82. **Journal as a symptom relation; timezone card's Edit fixed.** Symptoms
    can also relate to 📔 Journal (a fourth toggle in Settings and chip in
    the Symptom form): today's journal entries before now (or the latest
    earlier one) are noted, counting from their until, e.g. "📔 2 hrs ago
    (Drove 6 hours)". The "Timezone changed" card's Edit now opens its own
    form instead of the fast-start editor (only "Fast started" uses that).

83. **Symptom context looks back a limited time.** The lines noted with a
    symptom only include what happened recently: 24 hours for meals and
    pills, 48 hours for activities and journal entries; older items (like
    "Home gym 104 hrs ago") are left out.

84. **Dad's Add Entry above Upcoming.** On Dad's shared Timeline the Add
    Entry card (with "From a screenshot") now comes before Upcoming and his
    logged entries, since adding is what's done most there.

85. **Compact Stats header.** The "📊 Stats and History" title is gone; a
    small 📃 List / 📊 Charts switch and a filters chip ("🔍 Dec 22 – 29
    ▾") share one row. Tapping the chip opens Type (on the List), From and
    To underneath; Search stays visible on the List, and Reset filters
    shows whenever the filters aren't the default.

86. **Plan links to its settings.** The Plan card has an "Edit plan ›"
    link (to the right of "Skip all remaining") that opens Settings
    scrolled to 🔁 Recurring Pills, with Physical Activities and Recurring
    Meals below it, the way "See plan ›" on Home leads to Plan.

87. **Upcoming folds while the next item is far off.** On Home, while
    today's next planned item is more than an hour away, Upcoming is one
    line ("🔔 Next at 2:00 PM · Pau D'arko 7 & Ginger 7 +1 more ▼"); a
    tap opens it, ▲ folds it again. Within the hour, or overdue, it's open
    as before. Other days and Dad's Upcoming are unchanged.

88. **Medical Visits.** A ⛑️ Medical Visits card on the Plan screen lists
    booked visits (date, optional time, notes; soonest first, purple within
    a week, amber once past and still open) and visits "To schedule" (due
    between two months; red once the window has passed). "Set date" books
    one. Booked visits in the next 7 days show in Home's Upcoming card;
    tapping one opens it on Plan. On the day: ✓ Done (logs a ⛑️ Visit on
    the Timeline with "How did it go?" notes), 📅 New date, or Cancel
    visit, each with Undo. "🔁 Repeats yearly" puts next year's visit back
    on "To schedule" for the same months once it's done. Saved as schedule
    rows with the "medical" category (no database change). Dad's account
    doesn't have it yet.

89. **Photo reading notes.** Settings has a 📷 Photo reading notes card
    (up to 1000 characters) with standing guidance for reading one's own
    food photos, such as "A milky coffee with latte art is almost always my
    oat milk cappuccino". The server reads them from the settings and sends
    them with every own-account photo; they only guide naming. The photo
    box in the Food form, and in an opened meal, has a folded "✏️ Add a
    note for this photo" for a one-off note ("almond milk, not oat milk
    this time"), which wins where the two disagree. Results read with the
    notes say so. Dad's screenshot reading is unchanged.

90. **Short names for packaged food read from photos.** The food photo
    reader names a packaged product in two or three everyday words
    ("Smoothie pouch", "Greens") and puts what the label says (brand,
    product, flavors) in Notes. Plates of food are still listed dish by
    dish. Dad's screenshot reading is unchanged.

91. **Photo-first Food form.** Adding Food on one's own account starts with
    big 📸 Camera / 🖼️ Gallery buttons and a folded "💬 Add a hint for the
    photo" (the reader note, renamed so it isn't confused with the entry's
    notes), then "— or type it —" with a one-line, growing "What did you
    eat?". After a photo, its result shows as one box (name, details, "Read
    with your photo notes") with ✏️ Edit, "Add more: 📸 🖼️" and Undo,
    instead of the typing fields. Time and Until sit side by side, and the
    notes field is now "Details", folded behind "+ Add details" unless it
    has something. Adding a photo to a logged meal keeps its fields, with
    the hint renamed there too.

92. **For the doctor: height, pill photos and a summary box.** Settings has
    a 📏 Height card (feet and inches with lbs, cm with kg), kept as
    `heightCm` in the settings. A recurring pill's edit form in Settings
    has 📷 Photos (Camera / Gallery, up to 5, tap for full screen, ✕ to
    remove), stored like meal photos in their own table and deleted with
    the pill; pills with photos show a 📷 that opens them. The ⛑️ Medical
    Visits card has a "🩺 For the doctor" link, and a booked visit opened
    on its day shows the same box: height, the latest weigh-in and when,
    and the recurring pills, each with its 📷. Dad's account is unchanged.

93. **Photos with medical visits, and Past visits.** A booked visit opened
    on (or after) its day has 📷 Photos (optional) under "How did it go?";
    they're kept with the ⛑️ Visit entry that ✓ Done logs. Add entry ›
    Visit has the same picker, and an opened Visit entry has the photos
    editor (add, remove, full screen). Visit photos reuse the entry photo
    table (food and medical entries) and are kept sharper than meal photos
    (up to 2200 px, stepping down to fit the size limit), one per upload.
    The Medical Visits card ends with a folded "🗂️ Past visits (N)":
    every logged visit, newest first, with its date, time, notes and a 📷
    that opens its photos. Pill photos and visit photos share one
    component (KeptPhotos). Dad's account is unchanged.

94. **Next steps read from visit papers.** When photos are added to a
    ⛑️ Visit (on ✓ Done, in Add entry › Visit, or on the opened entry), the
    server reads all of that visit's kept photos with Claude
    (`/api/v1/visits/next-steps`, its own instructions in
    src/server/visit-papers.ts) and returns short bullet steps, leaving
    out personal identifiers. They're saved as `nextSteps` on the medical
    entry (at most 12, 300 characters each) and shown as "📋 Next steps"
    in Past visits; the opened entry edits them one per line. Steps edited
    by hand set `nextStepsEdited`, and a re-read then adds new steps below
    instead of replacing them. A visit with photos but no steps gets "📋
    Read next steps" in Past visits (also a retry after a failed read).
    Reads share the food photos' hourly budget. Dad's account is unchanged.

95. **Edit Notes and Next steps in Past visits.** Each visit in 🗂️ Past
    visits has "✏️ Edit", opening its Notes and 📋 Next steps (one per
    line) in place with Save / Cancel. Changed steps are marked as edited
    by hand, so a later read adds below them. Name, date and time are
    still edited on the Timeline.

96. **Compact Symptom form.** Related to shows its picks on one line
    ("Related to: 🍎 Food · Change") until Change opens the chips; Severity
    is five buttons (1 mild – 5 severe) instead of a slider; Time sits
    beside its label; Notes open with "+ Add notes"; the automatic context
    lines fold to "📎 Adds N lines to the notes (…) · Show ▼" and are still
    added to the notes. Dad's shared Timeline form is unchanged.
    Follow-up: Related to sits just above "+ Add notes", and the Time box
    is only as wide as the time.
    Second follow-up: "+ Add notes" sits beside Time, Cancel beside Log
    Symptom, and the "📎 Adds N lines" summary is gone; the automatic lines
    show under Notes once it's opened, and are still added when logged.
    Third follow-up: Time, Related to and Notes fold behind one "⚙️ Time,
    related to, notes ▼" link (the one-line Related to summary is gone).
    Unopened, the symptom is logged now with the usual relations; Notes
    with text keep it open.

97. **Delete a running fast.** The running fast's start-time editor, on the
    Day Timeline ("✅ Fast started") and on the ⏳ Fasting card, has Delete.
    After a confirm ("Delete this fast? It won't be saved.") it removes the
    open fast row, so nothing goes to history and the app shows Start Fast
    again. Completed fasts were already deletable from their entries.

98. **Start a fast over instead of stopping it.** Stop Fast before the
    fasting goal first asks "Stop after only 2h 45m?" with "🔄 Start over
    from now" (moves the running fast's start to now; the stretch before
    isn't kept), "Stop the fast" (ends it as before) and "Keep fasting"
    (closes the question). At or past the goal, Stop Fast ends it at once.

99. **Unified UI, step 1: one Spartacus for me and the people who share
    with me.** A name chip in the top bar ("👩 Me ▾") opens a menu of
    everyone who shares their Spartacus with me; picking one switches the
    whole app to theirs, in their colour (purple for me, teal for the first
    person, then amber, pink, blue). It always opens on Me. Four tabs: Home,
    Stats, Plan, Settings; Family sharing moved into Settings as a folded
    "👪 Family sharing" card ("Shared with me" rows switch person too).
    Their Home is my own Dashboard on their data, saved through the shared
    commit route (fasting actions, photos and visit reading stay
    owner-only; view-only sees no Add entry, Edit or confirm). Their Stats
    and Plan are still the old shared screens for now; their Settings shows
    only their Home cards. Settings › "🏠 Home cards" ticks and orders
    Fasting, Weight, Upcoming, Day Timeline, Blood Pressure and Sleep (drag
    ⠿ or ▲▼, saved at once, "↺ Revert to default"); Do not track still
    hides a category's card. New Blood Pressure and Sleep Home cards show
    the last reading with a + quick add. Add entry has one "📸 Photo or
    screenshot" button (mine and theirs) that reads meals, scales, apps and
    clinic messages into any kind of entry, reviewed before saving. An
    editor may change only another person's Home cards and typical
    symptoms among their settings (enforced on the server). Next: Stats,
    Plan, their health settings, then removing the old shared view.

100.  **Time since the last meal on the eating card.** While eating, the
      middle of the Fasting card's times row (between when the fast ended
      and when the next one is due) shows a small green chip: "2h 19m ago",
      or "No meal yet" with nothing logged. It's the same count as the Day
      Timeline's "since last meal": from the latest Food entry's end (its
      until, when it has one), including last night's dinner, updated as
      the clock ticks. Shows on the Home of someone who shares too.

101.  **Home cards: "Shown on Home" and "Not shown", and a Track box.**
      Settings › Home cards lists the cards Home shows, then the ones it
      doesn't. Drag ⠿ within or between the lists; ▲▼ reorder, and at the
      divider they cross it (▼ on the last shown card hides it, ▲ on the
      first hidden one shows it, both in purple). Empty lists say "Drag a
      card here…". The checkbox is now Track, only on Fasting, Weight, Blood
      Pressure and Sleep: it's their Do not track setting turned around
      (also in Fasting Goal, Target Weight and Tracked Categories, and it
      hides their Stats charts). Untracking moves the card to the top of
      Not shown, marked "not tracked"; tracking again (here or elsewhere)
      brings it back at the bottom of Shown; moving an untracked card onto
      Home tracks it. Revert to default resets the lists, not tracking. On
      someone else's Settings the Track boxes are greyed out until editors
      can change their tracking (step 4).

102.  **Tracking set in one place: Home cards.** The "Do not track" boxes
      in Target Weight and Fasting Goal, and the Tracked Categories card
      (which held only Blood Pressure and Sleep), are removed; the Track
      boxes in Settings › 🏠 Home cards are the one place. Folded, Home
      cards adds "· not tracking …" to its summary.

103.  **Weight & Height: one Settings card.** Target Weight and Height are
      merged into "⚖️ Weight & Height": a units switch on top (kg · cm or
      lbs · ft/in, in the person's colour) converts both fields at once,
      Target weight and Height sit side by side with their units inside
      the boxes, and one Save writes the target, the unit and the height.
      Folded: "Target: 56 kg · Height: 165 cm". An untouched height keeps
      its saved value exactly (5′ 5″ would otherwise turn 165 cm into
      165.1); an impossible height can't be saved.

104.  **One 🔁 Recurring card on Plan.** Recurring Pills, Physical
      Activities and Recurring Meals are merged into one card at the bottom
      of the Plan tab, with a tab per kind (💊 Pills N · 🏃 Activities N ·
      🍽️ Meals N, in the person's colour), each with its own list and
      - Add. Folded: "9 pills · 2 activities · 1 meal". They left Settings;
        "Edit plan ›" now opens this card instead of going to Settings. A
        shared person's Plan gets the same card, with the same edit access as
        before. Typical Symptoms and Photo reading notes stay in Settings.

105.  **Picture import: no more "conflicting record" on save.** A picture
      naming the same pill twice gave both entries the same Plan tick-off,
      and saving two ticks for one planned item on one day is refused, so
      the whole save failed with a generic message. Now each planned item
      goes to one entry (the next matching one if it's planned again that
      day, else "Don't tick anything"; taken ones are greyed in the
      picker), the Plan's ticks are read again just before saving (one
      ticked off on another phone meanwhile is updated or left alone), and
      a save still refused says which pill changed and to tap Add again.
