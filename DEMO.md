# Grid Fleet — Harbor Range demo (judges)

**Track:** NEAR AI Hackathon · games (+ security story)  
**Due:** 2026-11-14  
**Path in repo:** `.` (repository root)  
**Wallet / keys:** not required for this demo (mock testnet adapter only).

Harbor Range is Grid Fleet’s between-match harbor economy plus a scripted red-team week. NPC shipwrights buy salvage; a mock NEAR layer records settlements; three attacker personas stress stalls and spend policy without touching real keys.

## What you should see in ~5 minutes

| Step | Command or action | Pass criteria |
|------|-------------------|---------------|
| 1 | `npm install` (run from the repository root) | Completes without error |
| 2 | `npm test` | All Node tests green (harbor + engine + match + bundle) |
| 3 | `npm run harbor:demo` (or `harbor:hackathon:check`) | Full judge gate: hackathon checks + headless solo→harbor bridge test; stderr ends with `Harbor Demo PASS …` |
| 3b | `npm run harbor:judge:check` | Fast film cut: Range + Week + Settlement PASS lines plus `Harbor Judge Demo PASS …` (no bridge spawn) |
| 4 | `npm run harbor:range` | JSON on stdout; stderr ends with `Harbor Range PASS …` |
| 4b | `npm run harbor:week` (optional) | Background-trader week only (no attackers); stderr `Harbor Week PASS …` |
| 4c | `npm run harbor:settlement:check` (optional) | Sample NEP-245 JSON on stdout; stderr `Harbor Settlement PASS …` |
| 5 | Optional play | `npm start` → `http://127.0.0.1:8080` → one solo duel; status line mentions harbor coin/salvage and mock settlement count after the match |

## Harbor Range sim (headline proof)

```bash
npm run harbor:range
# one-line PASS on stderr only (quiet JSON):
npm run harbor:range:check
# optional deterministic seed:
node scripts/run_harbor_range_sim.js 42
```

Expected shape (values will differ by seed):

```json
{
  "days": 7,
  "seed": 1,
  "playerCoin": 1008,
  "settlements": 2,
  "openStalls": 1,
  "stallsSurvivedAttack": true,
  "attackReports": [ "... 7 entries ..." ]
}
```

Numeric fields vary by seed; **`stallsSurvivedAttack` must stay `true`** on default seed `1`. After the JSON blob, stderr prints one line, e.g. `Harbor Range PASS seed=1 openStalls=1 settlements=2 playerCoin=1008` — grep-friendly for judges and CI.

Each `attackReports[i]` rotates **iron_flooder** → **wash_trader** → **buy_everything** (days 0–6). The sim fails (exit code 1) if every stall closes or the report is malformed.

Per-day attack object (day 0 example):

```json
{
  "attacker": "iron_flooder",
  "trades": 1,
  "openStalls": 2,
  "events": [{ "ok": false, "error": "\u2026", "openStalls": 2 }]
}
```

`buy_everything` days use `attempts` instead of `trades`. Validators: `validateHarborAttackReportEntry` / `validateHarborRangeReport` in `src/harbor/sim.js` (also exercised by `npm test` golden seed `1`).

## Attacker personas (chain-free)

| ID | Behavior | What it tests |
|----|----------|---------------|
| `iron_flooder` | Dumps iron on Ironmonger until stall breaks or bot dry | Inventory flood / stall solvency |
| `wash_trader` | Rapid timber/canvas sells to Timberyard | Wash-style volume |
| `buy_everything` | Injects coin and attempts every upgrade | Runaway agent spend (policy maps to dry-run in `scripts/harbor_spend_policy.py`) |

Implementation: `src/harbor/attackers.js`. Simulation orchestration: `src/harbor/sim.js` (`runHarborRangeSim`).

## Solo game loop (browser)

1. Place fleet, play vs AI.
2. On game over, `src/harbor_bridge.js` docks salvage into the harbor session and settles against the mock adapter.
3. Read coin/salvage in the status line (full harbor UI panel is a follow-up PR).

## NEAR boundary (sketch only)

- Multi-token settlement sketch: `contract/harbor-market/` (NEP-245-style batch mapping in `src/harbor/near/nep245.js`).
- **Do not deploy** unless you supply your own testnet keys via environment; `scripts/deploy_harbor_testnet.sh` is testnet-only and must not contain secrets in git.
- Explorer links in tests use the mock `testnet.nearblocks.io` pattern.

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| `Cannot find package 'esbuild'` | Run `npm install` in this directory |
| `harbor:range` exit 1 | Re-run with seed `1` or `42`; file an issue if `stallsSurvivedAttack` is false on default seed |
| Docker / Nakama | Optional for online 1v1; solo demo does not need `docker compose` |

## Video script

Founder-facing beat sheet (not required for judges): `DEMO_SCRIPT.md`.
