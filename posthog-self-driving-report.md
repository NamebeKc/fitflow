# PostHog Self-driving setup report

> ⚠️ **Needs your attention**
> - Connect an inbound Support channel before Conversations can produce ticket findings.
> - Generate browser traffic so Session Replay and the two Replay Vision monitors can begin observing.
> - Re-run `npm run build` with more than two minutes available; compilation and TypeScript checks passed, but page-data collection timed out.

## Summary

PostHog Self-driving is configured for this web application. Session Replay, Error Tracking, and Support were enabled; health, error, and support signal sources were enabled; and Replay Vision monitors now feed eligible findings into the Self-driving inbox.

Fresh scout configurations are picked up within about 30 minutes. Findings will begin appearing in the [Self-driving inbox](https://eu.posthog.com/project/247991/inbox) as data and recordings arrive.

## AI data processing

Approved.

## GitHub

Connected before this run through the PostHog GitHub App.

## Products enabled

| Product | Status | Notes |
|---|---|---|
| Session Replay | Enabled | Browser initialization was updated to stop disabling recording; sensitive inputs remain masked. |
| Error Tracking | Enabled | Browser initialization has no exception-capture opt-out. |
| Support (Conversations) | Enabled | An inbound channel is still required before support tickets can arrive. |

## Signal sources

| Source product | Source type | Action |
|---|---|---|
| `health_checks` | `health_issue` | Enabled (source config `01a159e1-5dde-77a6-85c0-f993327a5bad`). |
| `error_tracking` | `issue_created` | Enabled (source config `01a159e1-5bbf-7fd5-b085-e7fdda559e06`). |
| `error_tracking` | `issue_reopened` | Enabled (source config `01a159e1-5bce-7712-95a9-bcaf0c2e182f`). |
| `error_tracking` | `issue_spiking` | Enabled (source config `01a159e1-5bce-767a-adde-25db3158f79b). |
| `conversations` | `ticket` | Enabled (source config `01a159e1-5ba8-75f7-bbb3-def8a72bd47b); dormant until a support channel is connected. |
| `signals_scout` | `cross_source_issue` | On by default; no configuration row was needed. |
| `session_replay` | `session_analysis_cluster` | Deliberately skipped: Replay Vision scanners are the active replay route. |
| `logs` | `alert_state_change` | Skipped: no evidence that PostHog Logs is in use. |
| `endpoints` | endpoint failures / breakdown limits | Skipped: endpoint usage could not be checked because the current MCP connection lacks endpoint read access. |

## Connected tools

No external connected-tool source was selected in this run. GitHub Issues, Linear, Jira, Sentry, and Zendesk remain **not used** for Self-driving responders; no warehouse-source connection or dormant responder was created.

## Scout troop

### Enabled troop

- **General** — cross-product correlations and surfaces without a focused specialist.
- **Product analytics** — core product-flow regressions across funnels, retention, lifecycle, stickiness, and paths.
- **Web analytics** — acquisition channel changes, landing-page health, and web traffic regressions.
- **Observability gaps** — meaningful event activity that lacks insight, dashboard, or alert coverage.

**Operational:** Inbox validation remains enabled. It runs report follow-up checks and sits outside the troop ceiling.

### Disabled scouts

Twenty-four built-in scouts remain disabled because their associated products are not evidenced as actively used, or they would duplicate an enabled route. In particular:

- **Error tracking** is covered by the native error responders.
- **Session replay** is covered by the Replay Vision monitors below.
- **AI observability**, **revenue analytics**, **surveys**, **logs**, **experiments**, **feature flags**, **customer analytics**, **data pipelines**, **data warehouse**, **APM**, **CSP violations**, **web vitals**, and other specialist surfaces remain off until their product data is in active use.

### Limits

| Limit | Value |
|---|---:|
| Maximum scout runs/day | 100 |
| Runs used today | 0 |
| Runs remaining today | 100 |
| Enabled-scout cap | 250 |
| Slots used by enabled operational scouts | 1 |
| Free non-operational/custom slots before this setup | 249 |

Announcement: “Scouts are in early access. Each project gets up to 100 scout runs a day. Contact team-self-driving@posthog.com if you need more.”

## Custom scouts

No custom scouts were created. Two targeted proposals were presented and declined:

- **Member activation health** — would have watched the journey from account creation through setup to first workout, with entry-volume collapse and activation weakening as the discriminators. This is partly covered by Product analytics but would have added entry-volume coverage.
- **Subscription recovery health** — would have watched trials, conversions, payment failures, recovery, and access denials together. This was an uncovered billing-lifecycle surface because Revenue analytics is disabled and no revenue warehouse source was found.

The generic scout troop, native error source, and Replay Vision route already cover generic anomalies, errors, and replay friction. If a future custom scout is noisy, set its `emit` configuration to `false` in PostHog to switch it to dry-run mode.

## Replay Vision scanners

A scanner is an LLM that watches individual session recordings on a schedule and pushes eligible findings into the inbox. Replay Vision is the only component in this setup that spends Replay Vision credits; each finding enters at half weight and needs corroboration before it is promoted into a report.

No recordings existed at setup time. Both scanners are armed and begin working automatically as soon as recordings arrive.

| Status | Scanner | What it watches | Query scope | Sampling | Estimated monthly usage |
|---|---|---|---|---:|---:|
| Created | [Workout log breakage](https://eu.posthog.com/project/247991/replay-vision/01a159e8-2422-7dde-b8fa-771ce481eae2) | Clearly visible failures while a member logs a workout. | URL contains `/log`, the completion flow where a completed workout reaches the training record used by the coach. | 50% | 0 observations / 0 credits |
| Created | [Workout logging frustration](https://eu.posthog.com/project/247991/replay-vision/01a159e8-23d1-70aa-8f79-9d05db18a3b0) | Visible struggle while logging a workout. | Sessions containing a `$rageclick`; no URL filter was added to avoid overlap with the breakage monitor. | 100% | 0 observations / 0 credits |

The organization had 7,500 Replay Vision credits remaining when scanners were created. Rate scanner observations with thumbs up or down after they arrive to improve their future results.

## Repository changes

| File | Change |
|---|---|
| `src/lib/analytics.ts` | Removed client-side overrides that disabled session replay and autocapture; existing input masking remains configured. |
| `.env.local` | Added the public client PostHog key and EU ingestion host through the environment configuration tool. |
| `posthog-self-driving-report.md` | Created this setup report. |

## Follow-ups

- [ ] Connect an inbound Support channel (email, inbox, or Slack) in PostHog before Conversations can produce ticket findings.
- [ ] Generate browser traffic after deployment. The project had no recordings during setup, so Replay Vision monitors cannot produce observations yet.
- [ ] The project profile was not yet built; PostHog started its build automatically. It will improve future usage-ranked setup decisions.
- [ ] If endpoint monitoring is relevant, reauthorize the MCP connection with `endpoint:read` and check whether PostHog Endpoints are in use.
- [ ] To add external issue, support, or error-tracking sources later, use [new data warehouse source](https://eu.posthog.com/project/247991/pipeline/new/source) and then enable its responder in Self-driving.
- [ ] `npm run build` compiled successfully and completed TypeScript checks, but timed out while collecting page data. Re-run the production build in an environment with more than two minutes available to confirm the final page-data stage.

## What happens next

The scout coordinator picks up fresh configurations within about 30 minutes. Scout runs draw from the verified 100-runs-per-day budget; findings cluster into reports in the inbox, and immediately actionable reports can start coding tasks.
