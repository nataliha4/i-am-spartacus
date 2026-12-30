import { html } from "hono/html";
import { policyConfiguration } from "./public-config";

export async function policyPage(path: string) {
  let policy: ReturnType<typeof policyConfiguration>;
  try {
    policy = policyConfiguration();
  } catch {
    return new Response(
      "The operator has not configured the public policy yet.",
      { status: 503 },
    );
  }
  const privacy = path === "/privacy";
  const content = privacy
    ? html`
        <h2>Data and purpose</h2>
        <p>
          We store your Google account identifier, name, verified email, and the
          health and activity records you choose to enter, to provide your
          private tracker across devices. Google handles sign-in and receives
          the sign-in request; we request only basic identity information
          (openid, email and profile). We do not send tracker records to Google,
          display Google avatars, or retain Google access, refresh or ID tokens
          after sign-in.
        </p>
        <p>
          The app uses an essential session cookie. Installed apps cache static
          assets, not authenticated API responses. Tracker data is held in page
          memory while you use the app. Exports you download and data in the old
          browser-only tracker remain under your control.
        </p>
        <p>
          If you fill in a meal from a photo on your own Timeline, or use "From
          a screenshot" on a Timeline shared with you, the picture you choose is
          sent to Anthropic's Claude API to read the food or readings in it,
          together with any note you add for the reader and that Timeline's
          timezone. The note is not stored. For your own photos, the Photo
          reading notes you keep in Settings are sent too; they are stored with
          your settings and included in exports. A smaller copy of a photo of
          your own meal is kept with the food entry it became part of, so you
          can look at it again, until you remove it or delete that entry or your
          account; exports don't include these photos. Photos you add to a
          logged ⛑️ Visit (papers from the visit) are kept the same way, at
          higher detail so print stays readable. Where reading photos is set up,
          a visit's photos are also sent to Anthropic's Claude API when you add
          them (or tap Read next steps), to list the next steps the papers set
          out; the reader is told to leave names, dates of birth, record,
          member, insurance and Social Security numbers out of the steps. The
          steps are saved with the visit and included in exports. Photos you add
          to a recurring pill (its bottle or label) are kept the same way, until
          you remove them or delete that pill or your account; they are only
          stored, never read or sent anywhere. Screenshots read for a Timeline
          shared with you are not stored; only the entries you review and add
          are saved.
        </p>
        <h2>Access and retention</h2>
        <p>
          Your tracker is private to your account. The service operator and
          infrastructure providers may access stored data to operate, secure,
          restore or support the service. This app includes no advertising or
          analytics integrations.
        </p>
        <p>
          We retain account and tracker records until you delete the account or
          ask the operator to remove it. Inactive accounts are not automatically
          deleted. Sessions expire after 14 days; expired sessions and OAuth
          state are periodically removed. Mutation retry receipts expire after 7
          days. Expired rate-limit records are periodically removed, normally
          within an hour; those counters can temporarily contain IP addresses or
          IPv6 subnet prefixes. Sessions include IP and browser metadata.
        </p>
        <p>
          Operational request logs contain request identifiers, routes, response
          status and timing; the application does not log request bodies,
          cookies or OAuth query strings. The operator retains operational logs
          for up to ${policy.logDays} days and backups for up to
          ${policy.backupDays} days. Infrastructure access logs must follow the
          same policy.
        </p>
        <h2>Your controls</h2>
        <p>
          Use Account &amp; data to download your records or permanently delete
          your account. Deletion removes the account, tracker, linked logins and
          sessions from the live database immediately. Copies in backups expire
          within the backup retention period; if a backup is restored, the
          operator must reapply deletion requests before reopening access.
          Downloaded exports and old browser storage are not removed by account
          deletion.
        </p>
        <p>
          For access, correction, deletion, or privacy questions, contact
          <a href="mailto:${policy.contact}">${policy.contact}</a>. Do not
          include sensitive tracker records in an initial email.
        </p>
      `
    : html`
        <h2>Using the tracker</h2>
        <p>
          I AM SPARTACUS is a personal health and activity journal. It does not
          provide medical advice, diagnosis or emergency services. You remain
          responsible for decisions you make using your records.
        </p>
        <p>
          Sign in with a Google account you control. Keep your account secure
          and enter only information you have permission to store. Do not abuse
          registration, bypass limits, access another person's data or disrupt
          the service.
        </p>
        <h2>Availability and limits</h2>
        <p>
          Signup is open while account capacity is available (initially 100
          accounts). Each tracker is limited to 50,000 records and 5 MiB of
          stored JSON data. Imports must fit within a 4 MiB request. The service
          requires an internet connection and may be unavailable during
          maintenance. Download exports if you need an independent copy of your
          records.
        </p>
        <p>
          The operator may restrict abusive use or change service availability
          and limits. You can export your data and delete your account in
          Account &amp; data. Inactive accounts are not automatically deleted.
          See the <a href="/privacy">privacy notice</a> for retention and
          contact information.
        </p>
        <p>
          Questions about the service:
          <a href="mailto:${policy.contact}">${policy.contact}</a>.
        </p>
      `;
  return new Response(
    await html`<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width,initial-scale=1" />
          <title>${privacy ? "Privacy" : "Terms"} — I AM SPARTACUS</title>
          <link rel="stylesheet" href="/legal.css" />
        </head>
        <body>
          <main>
            <nav>
              <a href="/">Tracker</a> · <a href="/privacy">Privacy</a> ·
              <a href="/terms">Terms</a>
            </nav>
            <h1>${privacy ? "Privacy and retention" : "Terms of use"}</h1>
            <p>Operated by ${policy.operator}. Effective September 12, 2026.</p>
            ${content}
          </main>
        </body>
      </html>`,
    {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      },
    },
  );
}
