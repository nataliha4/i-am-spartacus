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
