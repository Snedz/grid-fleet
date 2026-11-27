# Grid Fleet idea plan

Prepared 2026-11-27 for Snowden, Mission Winning LLC. Owner review only; no implementation has started.

## Summary

Make Grid Fleet a free, solo-first browser tactics game where salvage from one naval duel buys a useful edge in the next. Validate that loop before investing in multiplayer, persistence, or blockchain. Keep the standalone Harbor Range as the reproducible economy sandbox, not a second game.

## Current state

- Grid Fleet is an MIT-licensed playable prototype, not an internal tool. The browser supports solo play against AI; optional online 1v1 uses an authoritative Nakama match module and local Postgres via Docker Compose. `src/` holds the duel engine, client and harbor rules; `client/` and `server/` build the browser and Nakama bundles; `scripts/` and `test/` contain the demo runners and regression checks. `contract/harbor-market/` is an undeployed Rust sketch.
- The current browser awards salvage at the end of a solo match and displays a status line. The trade and purchase functions in [the bridge](../src/harbor_bridge.js) are not wired to player controls in [the browser entry point](../src/main.js). A headless [solo-loop proof](../src/harbor/solo_loop.js) already exercises sale, sonar purchase, and the next-duel buff. The browser already knows how to show a sonar ping and apply armour; skiff is cosmetic. Harbor state is in memory. Mock settlement does not broadcast transactions; some current status wording implies otherwise.
- Existing planning evidence is the [README](../README.md), [judge walkthrough](../DEMO.md), [video beat sheet](../DEMO_SCRIPT.md), and [contract notes](../contract/README.md); the video script already proposes showing a sale and an upgrade. No checked-in AGENTS.md, separate research/plan/spec file, or docs tree was present. The video script references an external go/no-go note not in this checkout. Full local Grid Fleet history has three commits, ending with the Nov 14 hackathon snapshot (`4e033be`) and canonical MIT text (`5de33b9`). The README's earlier game dates are provenance claims, not history visible in this checkout.
- **Quick health:** `npm test` passed 55 core tests, both esbuild builds, and 3 server-bundle tests. `npm run harbor:judge:check` passed. `npm run test:harbor-policy` failed on `ModuleNotFoundError: No module named 'deny_matrix'`; the code imports a module from the original monorepo, and the full demo gate calls this check. The full gate, live browser, Docker multiplayer and Rust build were not run.
- [Harbor Range](https://github.com/Snedz/harbor-range) was extracted from Grid Fleet for a separate policy-testing audience. The shared harbor modules still match, with an additional adaptive scenario in the sibling. It has a [browser demo](https://snedz.github.io/harbor-range/) and [recorded verification](https://github.com/Snedz/harbor-range/blob/main/VERIFY.md) with same-seed comparison, a negative control and a 100-seed sweep. Its quick `npm test` passed 41/41 locally; the full battery was not rerun. It does not carry the game client or online server.

## Research findings

- **Target user and need (hypothesis):** Start with casual Battleship-like tactics players who want an immediate solo game with a reason to play a second round. No audience size, retention or willingness-to-pay data was found for Grid Fleet. Recruit five players who already enjoy tabletop or browser tactics, not just hackathon peers. Observe whether they understand the trade and choose a rematch without prompting.
- **Competition and price:** [PaperPlay Battleships](https://paperplay.app/games/battleships) already provides free browser play, solo AI and invite links; [CrazyGames Battleship](https://www.crazygames.com/game/battleship) is free and even offers XP and weapon unlocks. [Marmalade's official adaptation](https://www.marmaladegamestudio.com/games/battleship) has commander abilities and Classic Mode; [US Steam](https://store.steampowered.com/app/893050/Hasbros_BATTLESHIP/?cc=us) showed $12.49 base / $1.87 promotional on Nov 27, subject to change. Neither generic fleet combat nor unlocks alone differentiate Grid Fleet. Test a specific choice: sell now at a visible quote or hold salvage, then see what a purchased upgrade does. [FTL](https://store.steampowered.com/app/212680/FTL_Faster_Than_Light/) is a design reference for ship progression, not a direct competitor. Start free without ads, purchases, or monetization assumptions.
- **Hackathon:** The [official rules and track brief](https://nearhackathon.com/HACKATHON.md) say Games With Real Economies judges the game loop rather than the token; the named integrations are suggestions (Q-011). Testnet-only entries could qualify (Q-010), and public, reproducible local demos were allowed with an X video (Q-012). Prior work must be separated and disclosed (Q-001–005), and multiple entries had to be independent and cross-disclosed (Q-015). The submission deadline was Nov 14 at 23:59 UTC; this is a post-event plan. Grid Fleet's snapshot describes a Games entry, while the sibling says the game itself was not submitted. Neither the actual submissions nor eligibility/results were verified. [NEP-245](https://github.com/near/NEPs/blob/master/neps/nep-0245.md) is a final multi-token interface standard; a receipt shaped like it is not an on-chain settlement.
- **Platform:** The solo bundle can be served as static HTML/JS on an owner-approved host, e.g. [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages), subject to host limits and terms; it won't run Nakama/Postgres. Validate the touch layout and keyboard controls in the browser before considering native. Android is out of scope. If revisited with tokenized assets, [Google Play's blockchain policy](https://support.google.com/googleplay/android-developer/answer/13607354) requires a financial-features declaration when a game sells or lets users earn such assets and bars glamorizing potential earnings; also review its [payments](https://support.google.com/googleplay/android-developer/answer/10281818) and [real-money gaming](https://support.google.com/googleplay/android-developer/answer/9877032) policies before adding any conversion, staking, prizes or purchases.

## Reuse candidates

GitHub repository pages and default-branch commit histories checked 2026-11-27. Stars are a snapshot; last activity below means the latest default-branch commit date (UTC). All listed licenses are permissive; no copyleft candidates are proposed.

| Repository | License | Stars | Last activity | Exactly how to reuse |
| --- | --- | ---: | --- | --- |
| [microsoft/playwright](https://github.com/microsoft/playwright) | Apache-2.0 | 101,204 | 2026-11-27 | Dev-only Chromium smoke of the real solo browser flow: dock, sell, buy sonar, start duel two and see the ping. Keep Node tests for business rules. |
| [dubzzz/fast-check](https://github.com/dubzzz/fast-check) | MIT | 5,329 | 2026-11-27 | Later, generate legal and refused sequences in Node tests for non-negative reserves and no receipt on refusal; keep shrunk failures as regression cases. Not needed for Milestone 1. |
| [heroiclabs/nakama](https://github.com/heroiclabs/nakama) | Apache-2.0 | 13,790 | 2026-11-27 | Keep the existing match runtime rather than building a backend if invite-only play is validated. Run no service for the solo trial. |
| [heroiclabs/nakama-js](https://github.com/heroiclabs/nakama-js) | Apache-2.0 | 221 | 2026-11-27 | Keep the existing browser session/socket client for a future friend-play pilot; no new dependency for solo. |
| [Snedz/harbor-range](https://github.com/Snedz/harbor-range) | MIT | 0 | 2026-11-14 | Use its report fixtures and same-seed/negative-control conventions for parity checks if market rules change. Link to its demo rather than copying its runner or moving the game. |

## Options considered

| Direction | Advantage | Trade-off |
| --- | --- | --- |
| Keep current direction: maintain a combined game-and-economy hackathon showcase | Low immediate effort; keeps the judge narrative intact. | Economy remains mostly a terminal demo; the player can't make the key trade. |
| **Solo-first, two-duel browser game** | Tests the distinctive trade-to-upgrade loop using the existing game and mock market. Starts immediately without a wallet or waiting for a match. | The loop may not motivate a rematch after the novelty wears off. |
| Multiplayer-first with friend invites and progression | Could create a social reason to return and reuse Nakama. | Hosting, onboarding and fairness work would precede evidence that progression is fun. |
| Merge into Harbor Range; make the game a sample workload | Consolidates duplicated economy code and focuses on policy maintainers. | The sibling has no full game or backend; importing them blurs its purpose. Prefer this only if the owner wants a policy tool and no standalone game. |

## Final idea

Build a short, free solo browser experience: finish a duel, see what you salvaged, sell some at the harbor, then buy sonar to reveal a cell in the next duel. The trade should visibly affect the next game; a rematch without trading must also work. Keep the player economy local, simulated and resettable, with no real assets or accounts, and leave the deeper stress-testing story in Harbor Range. This is the smallest useful experiment because the game, ledger and sonar already exist; what's missing is a player-facing decision and evidence that it's worth making.

## Milestones

### Milestone 1 — Playable two-duel slice

After owner approval, add a small post-match Harbor panel around the existing bridge, market and sonar logic. Expose the supported sale routes the headless proof relies on, quotes, coin and inventory, and one upgrade (sonar). Keep an explicit skip/rematch and reset; state lasts only in the current tab session. Don't add multiplayer features, new upgrades, persistence, telemetry, wallets or live settlement. Document what runs from the public clone and distinguish that from the optional monorepo policy check.

**Acceptance criteria**

1. From a clean clone, `npm ci` then `npm start` serves solo play. A win or loss docks once and shows that duel's salvage plus current balances. The panel, fleet placement and rematch are usable with keyboard and on a phone-sized browser.
2. A representative full solo run earns enough salvage to buy sonar after sales. A valid sale shows the quantity and quote and updates salvage and coin; a refused sale explains why, changes neither player balance nor receipt count, and doesn't block rematch. A player with too little salvage can skip, not get stuck.
3. A valid sonar purchase deducts the price once; the next battle shows the existing sonar reveal. A duplicate or unaffordable purchase is visibly rejected. Rematch without purchase and explicit reset work, with no online service, wallet, or transaction broadcast. Any receipt shown is labeled simulated, never live testnet.
4. `npm test` (including both builds), `npm run harbor:judge:check`, and one Chromium smoke of dock → sale → sonar → next battle pass. A fresh-clone reviewer can follow the documented standalone commands without `deny_matrix`.
5. In five first-time target-user sessions, at least four complete the trade-to-sonar loop unassisted and can say how it changed the duel; at least three choose a second duel before being asked to. Observe the natural rematch choice before prompting completion. Record counts and friction in notes; if either threshold misses, revise or pause before adding scope. These are directional signals, not retention estimates.

### Later milestones

- **Milestone 2 — Polish if the slice works.** Tune duel length, quote clarity, and progression balance. Add opt-in local persistence or a short campaign only if trials show a need. Agree where shared economy rules live before diverging from Harbor Range; add parity checks on agreed fixtures.
- **Milestone 3 — Invite-only multiplayer pilot if requested by players.** Reuse Nakama, keep progression out of competitive balance initially, and assess hosting, privacy and support before opening it up. Native distribution, wallets and paid features require separate approval and evidence of player value.

## Risks

- Free alternatives already deliver the basic game; a market step could feel like a chore. Use the playtest gate before broadening scope. Upgrade access may favor winners; examine both win and loss paths, and avoid putting persistent advantages in PvP.
- The broad judge command currently depends on missing monorepo code. Document the reproducible subset, don't silently weaken the policy test, and don't describe a green demo as proof of production spend safety.
- Duplication can cause market rules and test fixtures to drift. Give each repo a purpose and agree an owner/source of truth before any shared-rule changes; no repo merge in the slice.
- Mock receipt language can mislead, and the two repos document different submission histories. Keep settlement explicitly simulated and ask the owner to confirm provenance before future publicity.

## Open decisions for the owner

- Approve the free browser-first slice and five-player gate? Who can recruit the testers?
- Who owns shared market rules, and is Harbor Range to remain standalone?
- Which repository or projects were actually submitted, and is an official submission link available?
- Is the Python policy gate intended to be standalone, or should it be documented as monorepo-only?
- Where may a free playtest be hosted, and is friend play worth revisiting only after the solo gate?

## Recommendation

**Build**, after owner approval, but authorize only Milestone 1. Keep Grid Fleet as the game and Harbor Range as the policy sandbox. If users don't choose a rematch or understand why the trade matters, pause expansion and decide whether to iterate once or preserve the project as a demo. Do not merge the repos, deploy a contract, or add monetization on the strength of the hackathon prototype.
