# Chrome extension and monetization strategy

October 30, 2026. User direction: consider a Chrome extension for convenient use alongside YouTube, and evaluate future product and technical decisions against eventual monetization. This document records recommendations and validation hypotheses; it does not establish pricing, revenue, platform approval, or a release commitment.

## Recommended product shape

One product with a web workspace and a Chrome companion, sharing the existing Next.js/TypeScript backend, PostgreSQL library, jobs, account identity, and eventual paid entitlements. Keep the selected staged modernization. An extension does not require rebuilding the application.

Start with a Manifest V3 side panel opened by the toolbar icon while the user is on YouTube. The panel should identify the current playlist from its URL, show import progress, search its saved snapshot, and later support review decisions. The web workspace handles larger comparisons and organization plans. Chrome supports site-specific panels alongside page content. [Side Panel API](https://developer.chrome.com/docs/extensions/reference/api/sidePanel).

| Approach | Benefit | Recommendation |
| --- | --- | --- |
| Web workspace | Space for large libraries and detailed review; reusable backend | Continue the current build |
| Chrome side panel | Useful controls remain available while browsing YouTube; little dependence on its page layout | Next extension experiment after live import is proven |
| Buttons or badges injected into YouTube | Closer integration with individual entries | Separate approval-dependent option, with additional maintenance cost |
| Extension containing the whole product | Local convenience | Poor fit for durable jobs, shared account state, and unified billing |

Content scripts technically can modify a page's DOM. However, YouTube's API developer policies section III.F.1 requires prior written approval for changing or interfering with YouTube application interfaces. The recommendation to use Chrome's own panel avoids relying on those page modifications; it is not a guarantee of platform acceptance. Existing extensions do not prove that our proposed integration is approved. [Content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts), [YouTube user-experience policy](https://developers.google.com/youtube/terms/developer-policies#f.-user-experience).

## First extension experiment

Proposed flow: owned playlist on YouTube → toolbar click → panel shows the playlist and connected account/channel → user starts or opens its import → complete saved results become searchable in the panel → larger review opens in the web workspace.

- Provide meaningful search and import status in the panel. A store release cannot be only a button launching the website; Chrome's minimum-functionality policy excludes that pattern. Limit permissions and data collection to the disclosed playlist-organization purpose. [Chrome Web Store policies](https://developer.chrome.com/docs/webstore/program-policies/policies).
- Begin with user-initiated URL context, using `activeTab` where sufficient. Request API-origin access and other permissions only for implemented features. Avoid a general browsing-history permission and continuous background collection.
- Fetch playlist contents through the authenticated server/API path. Do not base completeness on visible page rows or reuse YouTube login cookies. Show the app's connected channel explicitly: the active YouTube tab may belong to a different account.
- Keep the first panel read-only. Add review and approved write actions only when the corresponding server workflow is reliable. Opening a page must not trigger an import, paid analysis, or playlist edit automatically.
- Test tab changes, YouTube navigation without a page reload, account mismatch, expired app sessions, worker restarts, large playlists, and panel closure during an import.

## Architecture implications from the current code

`server/imports.ts`, `server/library.ts`, and the persisted jobs can serve both clients. Extract shared request/response types when building the extension, without moving unrelated pages or creating a new service prematurely. Package the panel's TypeScript/React UI as an extension build; do not assume the Next.js website can simply become an extension bundle.

The current `server/auth.ts` and library action route enforce the website's exact origin and cookie session. Direct extension requests are not implemented. Add an explicit extension authentication adapter before enabling them: a reviewed one-time sign-in handoff, exact registered extension/redirect identities, short-lived app credentials, revocation, and server-side account authorization. Keep the existing website origin checks. CORS is not authentication, and broadening trusted origins is not a substitute for this work. Google refresh tokens and model API keys stay on the server.

The backend remains responsible for checkpoints, paid entitlements, usage limits, and future approved write execution. Chrome service workers may terminate when idle, so they must not own long-running imports. Package extension logic locally and exchange data with the server; Manifest V3 permits server communication but restricts remotely supplied executable logic. [Worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle), [Manifest V3 requirements](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements).

## Competitive position and revenue hypothesis

PocketTube already advertises playlist grouping, sorting, filtering, and YouTube integration. Its pricing page currently displays $3.99/month and includes playlist features. This is evidence of an existing paid offer, not proof of its revenue, retention, or our customers' willingness to pay. [Publisher's store listing](https://chromewebstore.google.com/detail/pockettube-youtube-playli/bplnofkhjdphoihfkfcddikgmecfehdd), [Publisher pricing](https://pockettube.io/pricing.html).

Recommended first audience to validate: people maintaining substantial learning or research playlists, especially topics where tools and methods change. The proposed advantage is a library that stays useful: persistent user rules and keep decisions, evidence-backed review suggestions, and dependable execution. The extension supplies convenient access and a potential discovery channel. Neither extension installation nor adding AI is a defensible advantage by itself.

| Offering hypothesis | Value to test |
| --- | --- |
| Free companion and basic library | Experience a useful workflow before paying; low-friction adoption |
| Pro membership | Saved organization workflows, user-defined rules, cross-playlist review, and recurring maintenance people actually revisit |
| Bounded AI allowance or additional credits | Advanced reviews with visible evidence, uncertainty, and a known cost ceiling, once the data flow and quality are established |
| One-time cleanup package | Alternative if customers organize episodically rather than finding ongoing subscription value |

A $6–10/month Pro range is an initial interview/offer-test hypothesis, not a chosen price or market forecast. Test the paid outcome against the lower-priced existing offer. Use one account and one entitlement across web and extension, with web checkout and server-verified billing state. Keep cancellation and data deletion distinct and clearly explained. Avoid unlimited AI or lifetime cloud-service promises before measuring recurring costs. Billing is not implemented and no payment-provider choice is required for the import slice.

YouTube permits selling API clients subject to its other restrictions. Its guidance also prohibits charging for services YouTube provides free. Paid packaging should therefore focus on independently valuable workflows and be reviewed as a concrete offer; basic API access or video playback must not be the paid proposition. AI/data-policy review remains necessary. [Commercial-use policy](https://developers.google.com/youtube/terms/developer-policies#g.-distribution-and-commercial-use), [Independent-value guidance](https://developers.google.com/youtube/terms/developer-policies-guide).

## Economics and release decisions

Quota capacity is separate from hosting or model spend. A playlist-item insertion costs 50 units; 100 insertions consume 5,000 units before playlist creation, reads, and recovery. The documented default shared budget for ordinary endpoints is 10,000 units/day for the project. Actual allocation remains unverified. A commercial editing offer needs demonstrated capacity and, if needed, a successful quota-extension process before promising scale. An extension does not remove that limit. [Insertion cost](https://developers.google.com/youtube/data/reference/rest/v3/playlistItems/insert), [Quota allocation](https://developers.google.com/youtube/v3/getting-started).

For each material feature or architecture decision, record:

1. The target user and useful outcome, including expected time saved or error avoided.
2. Why someone would return or pay, and what evidence would disprove that hypothesis.
3. Acquisition and activation impact: connection friction, first successful review, and whether the extension helps users reach it.
4. Contribution after model usage, hosting/storage/workers, payment fees, refunds, and support; separately track API quota consumption.
5. Platform eligibility and expected maintenance cost, including dependency on YouTube page changes.

Favor shared services, bounded jobs, measured usage, and reliable data over speculative infrastructure. Extend the existing read budgets into separate cost and write-operation accounting when those features are implemented. Before a public paid pilot, bound every reachable paid endpoint, including the existing optional transcription fallback. Do not sell or target ads using private playlist/browsing data.

## Revised sequence and validation

1. Finish live database/OAuth setup and prove complete import/reconnect/deletion with a real owned playlist. Current passing fixtures do not satisfy this acceptance step.
2. Build useful manual review and a small read-only companion panel against the same services. Compare the panel workflow with the web-only workflow on equivalent tasks.
3. Validate a concrete paid workflow with a small target-user cohort. Measure successful organization, time to first useful result, repeat use over several weeks, willingness to purchase, support burden, and cost per active/paying user. Interviews or store installs alone are insufficient evidence.
4. Deliver reviewed copy/edit operations within verified quota capacity; run AI evaluations on permitted data before offering AI assessments commercially.
5. Introduce billing only for a reliable, independently valuable offer with measured limits. Pursue injected YouTube controls only if approved and worth their maintenance cost.

The user confirmed the commercial objective and requested extension consideration. The particular panel design, price, target segment, and validation thresholds remain proposals. This update changes local planning documents only; it does not publish an extension, initiate outreach, alter YouTube, create billing, or change existing application behavior.
