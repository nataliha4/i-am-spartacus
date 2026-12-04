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
