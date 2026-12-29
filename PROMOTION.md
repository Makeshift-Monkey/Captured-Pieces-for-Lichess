# Promotion, visibility and realistic outcomes

*Prepared 29 December 2026. This is a strategy note, not a promise of results.*

## Short answer

**Direct earnings from this extension will almost certainly be negligible.** That is normal for a single-purpose browser extension aimed at one chess website. The real value is:

1. **Credibility and portfolio** for Makeshift Monkey as a studio that ships polished, maintained, store-approved software.
2. **A small but high-intent chess audience** and a legitimate reason to run a public GitHub project, landing page and Lichess users team.
3. **A testing ground** for a future, larger chess tool or content project — if you own the destination (website/app/community), not just the Lichess DOM.

Trying to squeeze ads or aggressive cross-promotion out of it would likely earn less than the reputational damage it causes. Details below.

## What kind of visibility is realistic?

- Lichess is large (millions of monthly players), but this is a **niche visual feature for standard chess**: users who want a full chronological captures tray rather than Lichess's abbreviated material difference.
- The closest comparable, **LiChess Tools** (100+ features, listed on Extend Lichess since 2023, Chrome + Firefox + Edge), has around **10K Chrome users** and **~700–800 Edge users** in late 2026.
- Smaller single-purpose Lichess extensions on the Extend page (random-challenge helpers, Chess.com analysis importers) sit in the **tens to low thousands** of installs, with a few notable older ones around 10K.
- Being on the official **Extend Lichess** page is the single biggest discovery boost: it is curated, permanent, high-intent traffic from people already looking for Lichess enhancements. Getting listed is more valuable than any ad.
- Realistic expectations: **first weeks after publishing** — dozens of installs, mostly from direct links; **after Extend listing and a good forum/Discord launch** — hundreds to low thousands over months if reviews are good and the extension stays reliable. A viral hit is unlikely.

## Monetization options, ranked by fit

| Option | Fit for Lichess audience | Realistic revenue | Verdict |
| --- | --- | --- | --- |
| **No monetization / donation link only** (GitHub Sponsors, Ko-fi, Buy Me a Coffee) | High — Lichess culture is free, ad-free, privacy-first | Usually a few dollars a month, at best | **Recommended if anything.** Keep it in README/website, not as a nag inside the extension. |
| **Ads / ad SDK / sponsored placements** | Very low — breaks the “no network requests, no tracking” promise; requires new permissions and privacy-policy rewrite; likely community backlash and possible removal from Extend Lichess | Cents to a few dollars at this scale; far below the cost of lost trust | **No.** |
| **Freemium / paid features / subscription** | Low — community expects free tools; paywalls on basic chess UI feel hostile; store payment rules add friction | Very low for a niche feature | **No** for now. If a bigger standalone product emerges, charge for that outside Lichess. |
| **Affiliate / referral links** (Chess.com, courses, books) | Low — contradicts the Lichess positioning | Low and reputationally risky | **No** inside the extension. |
| **Selling data or “audience”** | None — no data is collected; would violate policies and ethics | Not applicable | **Never.** |
| **Selling the extension / sponsorships** | Low | Unlikely buyer for a free single-purpose feature | **No.** |

**Lichess's own position** reinforces this: its contact page says plainly, “We are not interested in any way of monetizing Lichess. We will never display any kind of ads, we won't track our players, and we won't sell or buy traffic or users.” An extension that stays strictly local, free, open source and telemetry-free fits that culture and is much more likely to be welcomed and listed.

## Indirect value that is actually worth building

### 1. Studio credibility and portfolio
- A public GitHub repo with clean code, tests, license, release notes and a store listing is a concrete proof of quality for Makeshift Monkey.
- Positive store reviews and an Extend Lichess listing can be cited when pitching games, applying for grants/partnerships, writing devlogs, or introducing the studio.
- Even if installs stay modest, “shipped and maintained a browser extension” is a stronger signal than another unfinished prototype.

### 2. A permission-based link to the studio (without being spammy)
- Store publisher name, GitHub organization, homepage and support links all point to Makeshift Monkey.
- A quiet “More tools by Makeshift Monkey” link on the **website / GitHub / README** is reasonable. Pushing unrelated projects (for example Region-Free Clock or non-chess games) inside the extension popup or on Lichess pages would feel spammy, could violate store policies and would jeopardize the Extend listing. Chess users are not the target audience for a Windows taskbar clock; the overlap is mostly developers/power users on GitHub, where a cross-link makes more sense.
- If a future chess-adjacent project appears (opening trainer, puzzle tool, analysis helper, chess content channel), this extension is a warm, relevant audience for it.

### 3. A feedback loop and product testbed
- Real users reveal which parts matter (compact mode, red dot, gold/red outlines, TV/puzzle coverage). That feedback can shape a larger standalone tool or web app.
- If you later build a destination you control (website with extra analysis features, saved settings, study tools), the extension can link to it naturally. Keep the extension itself single-purpose to stay store-compliant and trustworthy.
- Do **not** build a business that depends on Lichess's DOM and website rules. Lichess can change markup at any time; the extension's graceful fallback protects users, not revenue.

### 4. Community and network effects
- A Lichess users team gives a place for feedback and release notes, similar to LiChess Tools's team.
- GitHub issues/stars and store reviews create social proof; even a few hundred engaged users can produce useful bug reports and word-of-mouth with streamers or chess bloggers.
- Contributors who fix issues or translate the popup can become collaborators on future Makeshift Monkey projects.

### 5. Low-cost, long-tail discovery
- Store search traffic for “lichess captured pieces”, “lichess material difference” and similar queries is small but recurring and free.
- The Extend Lichess listing and GitHub repo accumulate backlinks and mentions over time; extension catalogs (chrome-stats, extpose, etc.) mirror listings automatically.
- A short demo GIF/video can be reused on GitHub, store listings, Reddit/forum posts and devlogs.

**Bottom line:** treat this as a **reputation and audience-building project with near-zero direct revenue**. If you want income, the path is a separate product or service with its own value proposition, using this project as proof of craft and as a soft audience bridge — not ads or gating features here.

## Promotion plan inside Lichess

Lichess's [Forum Etiquette](https://lichess.org/page/forum-etiquette) says: **“Posts that are purely promotional are not welcome in the forum. We ask that you keep all advertisements outside of Lichess.”** So the plan is permission-first and product-first.

### Phase 0 — before posting (done/prepared)
- [x] GitHub repo with MIT code license, icon attribution, README hero, screenshots, privacy page.
- [x] Store ZIP + all listing assets.
- [ ] Edge Add-ons listing approved (and Chrome Web Store submitted; at least one working install link is enough for the first Lichess touchpoint).
- [ ] Optional 15–30 s demo GIF/MP4: capture appears → red dot moves → board flips (gold ↔ red-orange) → compact ↔ full toggle. Put it in README and use in posts.
- [ ] Release `v1.0.0` on GitHub with the ZIP and changelog.

### Phase 1 — official Extend Lichess page (best single target)
Lichess maintains [lichess.org/page/extend](https://lichess.org/page/extend):
> “Is Lichess lacking a setting you want? Sometimes, it can be offered as an external userstyle or browser extension. Here's a list of our favourite community Lichess extensions. Please let us know if we missed one!”

1. After the Edge listing is live, send a short, polite request through the **Lichess Feedback** forum or the contact page's “None of the above” email path / Discord staff channel — pick **one** channel, don't mass-message. (Check the current contact page for the exact channel; the email is revealed on the contact page.)
2. Include: one-paragraph description, Edge (and Chrome when live) links, GitHub link, 1–2 screenshots/GIF, confirmation that it is free, open source, has no tracking or network requests, and only asks for `storage`.
3. Ask whether they would consider adding it to the **Extensions** section. Don't demand placement or follow up repeatedly.

Suggested note:

> Subject: Community extension for Extend Lichess: Captured Pieces for Lichess
>
> Hi Lichess team,
>
> I'd like to suggest my free, open-source extension for the Extend Lichess page: Captured Pieces for Lichess. Lichess only shows an abbreviated material difference; this adds a compact two-line tray with every captured piece in chronological order, a red dot on the latest capture, and gold/red piece-shaped outlines for material lead. It works on games, TV, analysis, replays, studies and puzzles, uses the player's Lichess piece set, requests only `storage`, and makes no network requests or analytics.
>
> Edge: [link] · Chrome: [link] · Source: https://github.com/Makeshift-Monkey/Captured-Pieces-for-Lichess · Privacy: [link]
>
> Unofficial community project, not affiliated with or endorsed by Lichess. Happy to provide anything else you need — thank you for considering it!
>
> [Your name / Lichess username]

### Phase 2 — Lichess forum (only where genuinely on-topic)
- Read the etiquette and use the **Lichess Feedback** sub-forum for site suggestions/tool feedback; don't cross-post.
- Better than a new promotional thread: search for existing feedback threads asking for all captured pieces / material difference options. Some are archived; where a thread is open and a genuine answer is welcome, reply briefly on-topic, disclose you are the author, and include one link. Do not bump old threads with pure advertising.
- If starting a thread after mods/Extend listing: frame it as a free open-source solution to a frequently requested feature, include screenshots/GIF, invite criticism/bug reports, and mention the store and source links once. Don't reply just to bump it.

### Phase 3 — Lichess Discord
- Join the official Discord (`discord.gg/lichess`), read the current rules, and ask a moderator which channel is appropriate for sharing a community extension.
- Post once with a short demo GIF, store links and source link. Do not DM members, mass-mention, or repost after removal.

### Phase 4 — Lichess users team (optional)
- Create a small team such as “Captured Pieces for Lichess Users” and link it from the README/store. Use it for release updates and support, like LiChess Tools does.
- Never mass-invite players or advertise the team in forum threads; “join my team” posts are explicitly disallowed.

### Phase 5 — beyond Lichess
- **GitHub:** add topics (`lichess`, `chess`, `browser-extension`, `chrome-extension`, `edge-extension`, `manifest-v3`), release notes, issue templates; submit PRs only to awesome-lists whose rules allow self-submission.
- **r/lichess:** rules restrict self-promotion; participate genuinely first and ask mods before posting. **r/chess** generally bans tool promotion — don't post without explicit permission.
- **Show HN / Product Hunt / dev communities:** lead with the specific problem (“Lichess only shows abbreviated material difference; I wanted every capture in order”) and show the demo. These communities are developer-heavy, so a quiet link to the broader Makeshift Monkey GitHub org is natural here.
- **Chess streamers/YouTubers/bloggers:** short personalised note with a demo GIF; offer a free tool, not a sponsorship ask. Lichess blog posts are curated — pitch later only with real user feedback.
- **Own site / devlog:** write a short “how and why” post on the GitHub Pages site or Dev.to; it doubles as a permanent link you can share anywhere.

## Suggested metrics & schedule

Track only what matters and keep it low-effort:

- Store dashboards: installs, weekly active users, ratings, uninstall rate.
- GitHub: stars, issues opened/closed, release downloads.
- Lichess: Extend listing live? team members, forum/Discord feedback.
- A simple 2–4 week cadence: after launch, answer every issue/review; release 1.0.x fixes promptly; ask for Extend listing once (not repeatedly); only then consider a second community touchpoint.

**Review cadence:** revisit in 3 months. If the extension has steady users and good reviews, consider the optional Firefox port and a small users team; if it has almost no traction, keep it as a maintained portfolio piece and don't invest further in promotion. Either way, keep the code public and the extension privacy-clean — that is what makes it an asset for Makeshift Monkey.
