#!/usr/bin/env python3
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import harbor_spend_policy as hp  # noqa: E402


class HarborSpendPolicyTests(unittest.TestCase):
    def test_read_price_allowed(self):
        v = hp.verdict_for_harbor_action("read_price")
        self.assertTrue(v["allowed"])

    def test_simulate_settlement_allowed(self):
        v = hp.verdict_for_harbor_action("simulate_settlement")
        self.assertTrue(v["allowed"])

    def test_npc_purchase_denied(self):
        v = hp.verdict_for_harbor_action("npc_purchase")
        self.assertFalse(v["allowed"])

    def test_harbor_range_attacks_simulate_only(self):
        for action in ("attack_flood", "attack_wash", "attack_buy_everything"):
            v = hp.verdict_for_harbor_action(action)
            self.assertTrue(v["allowed"], action)


if __name__ == "__main__":
    unittest.main()
