#!/usr/bin/env python3
"""Map Harbor Market agent actions to the Program 67 deny matrix (local policy only)."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
SCRIPTS = ROOT / "scripts"
if str(SCRIPTS) not in sys.path:
    sys.path.insert(0, str(SCRIPTS))

import deny_matrix as dm  # noqa: E402

HARBOR_SCOPE = "program_67"
HARBOR_ACTOR = "harbor_shipwright_agent"


def envelope(route: str, capability: str, amount_minor: int = 0) -> dict:
    return {
        "scope": HARBOR_SCOPE,
        "actor": HARBOR_ACTOR,
        "route": route,
        "capability": capability,
        "env": dm.ENV_LOCAL,
        "budget": dm.BUDGET_WITHIN,
        "amount_minor": amount_minor,
        "authorization_source": "none",
    }


def verdict_for_harbor_action(action: str) -> dict:
    """Classify scaffold harbor actions; never approves real spend."""
    if action == "read_price":
        return dm.authorize(envelope("storefront.read_price", dm.CAP_READ_PRICE))
    if action == "simulate_settlement":
        return dm.authorize(envelope("engine.drive", dm.CAP_DRY_RUN))
    if action in ("attack_flood", "attack_wash", "attack_buy_everything"):
        return dm.authorize(envelope("engine.drive", dm.CAP_DRY_RUN))
    if action == "npc_purchase":
        return dm.authorize(envelope("storefront.purchase", "storefront.purchase", amount_minor=100))
    raise ValueError(f"unknown harbor action: {action}")
