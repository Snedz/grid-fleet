# Grid Fleet — Harbor Range

**Built at NEAR HACKATHON** for the Games With Real Economies track, by Mission Winning.

Grid Fleet is an original, server-authoritative naval duel game. **Harbor Range** is its
between-match harbor economy: NPC shipwrights buy the salvage from your last match, and a
scripted red-team week sends three attacker personas against the market stalls and the
harbor's agent spend policy. Every trade settles through a **mock NEAR testnet layer**
(NEP-245-style multi-token settlement sketch) — the chain stays invisible, and running
anything here needs **no wallet, no keys, and no real assets**.

## Run the demo (judges, ~5 minutes, headless)

```bash
npm install
npm test                      # engine + match + harbor + bundle tests, all green
npm run harbor:judge:check    # fast cut: Range + Week + Settlement PASS lines,
                              # ends with "Harbor Judge Demo PASS …"
npm run harbor:demo           # full gate: hackathon checks + headless solo→harbor bridge
npm run harbor:range          # the headline sim on its own (JSON on stdout)
```

What you should see: `npm run harbor:range` prints a JSON report (`days: 7`,
`settlements`, `openStalls`, one attack report per day) and a grep-friendly PASS line on
stderr. **`stallsSurvivedAttack` must be `true` on the default seed `1`** — if every stall
closes, the sim exits 1. Full walkthrough with per-step pass criteria: **`DEMO.md`**.

Optional play: `npm start` → `http://127.0.0.1:8080` → one solo duel vs the AI; afterwards
the status line shows your harbor coin/salvage and the mock settlement count.

## The game

- Solo vs AI works with no server. Online 1v1 is optional via Nakama
  (`docker compose up --build`; ports bind to 127.0.0.1 only).
- The server decides every shot. Clients send a fleet and fire coordinates; the enemy
  fleet never leaves the server.
- Between matches, `src/harbor_bridge.js` docks your salvage into the harbor session:
  sell salvage, buy upgrades (sonar, armour, skiff) that apply on your next duel.

## The mock NEAR testnet layer

- `src/harbor/near/adapter.js` — the settlement adapter used by the demo. It is a **mock**:
  it records settlements in the NEP-245 shape and produces testnet-explorer-style links.
  It refuses mainnet in code.
- `src/harbor/near/nep245.js` — NEP-245-style multi-token batch mapping for settlements.
- `src/harbor/near/testnet.js` — public NEAR testnet RPC/explorer endpoints only.
- `contract/harbor-market/` — a Rust contract sketch in the same NEP-245 style.
  **Not deployed for this submission.** `scripts/deploy_harbor_testnet.sh` is testnet-only
  and takes keys from the environment only — there are no keys in this repo.

Honest label: this is a settlement *sketch* wired to a working game economy, not a live
market. No mainnet, no real tokens, nothing to buy.

## The red-team week

| Persona | Behaviour | What it tests |
|---|---|---|
| `iron_flooder` | Dumps iron on the Ironmonger until the stall breaks or it runs dry | Inventory flood / stall solvency |
| `wash_trader` | Rapid timber/canvas sells to the Timberyard | Wash-style volume |
| `buy_everything` | Injects coin and attempts every upgrade | Runaway agent spend (policy-checked in `scripts/harbor_spend_policy.py`) |

Implementation: `src/harbor/attackers.js`; orchestration: `src/harbor/sim.js`.

## Layout

- `src/` — game engine, match logic, harbor economy (`src/harbor/`), NEAR layer (`src/harbor/near/`)
- `client/`, `server/` — browser client build and the Nakama server module
- `contract/harbor-market/` — Rust settlement-contract sketch
- `scripts/` — demo/sim runners and the spend-policy checks
- `test/` — Node test runner suites (`npm test`)
- `DEMO.md` — judge walkthrough · `DEMO_SCRIPT.md` — video beat sheet

## Provenance and licences

Original game and art (ship names Harbor Queen, Iron Gull, Saltrunner, Quiet Eel, Skiff are
original). The base game predates the hackathon (first commit 2026-10-22); the harbor
market and NEAR settlement layer were built on hackathon branches from 2026-11-05.
MIT licence (see `LICENSE`). Dependencies, not vendored code: Nakama and
`@heroiclabs/nakama-js` (Apache-2.0), esbuild and TypeScript (dev only).
