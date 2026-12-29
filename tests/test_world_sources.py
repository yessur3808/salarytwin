"""Exercise the hosted review without relying on live feeds."""

import io
import json
import unittest
from contextlib import redirect_stdout
from subprocess import CalledProcessError
from unittest.mock import patch

from scripts import world_sources as sources


def response(value):
    return json.dumps(value).encode() + b"\n200"


class ReviewTests(unittest.TestCase):
    def setUp(self):
        rules = {"IN": {"source": "actc"}, "AD": {"source": "example", "atlas": "andorra"}}
        self.actc = response({"taxYear": 2026, "countries": {"in": {"code": "IN"}}})
        self.atlas = response({"countries": [{
            "iso2": "AD", "currency": "EUR", "tax_year": "2026",
            "income_tax_brackets": [], "social_security_employee": 6.5,
        }]})
        self.reviewed = {
            "IN": sources.fingerprint([2026, {"code": "IN"}]),
            "AD": sources.fingerprint(["EUR", "2026", [], 6.5]),
        }
        files = {"world.json": rules, "world-sources.json": self.reviewed}
        self.enterContext(patch.object(sources.Path, "read_text", lambda p: json.dumps(files[p.name])))
        self.curl = self.enterContext(patch.object(sources, "check_output"))
        self.output = self.enterContext(redirect_stdout(io.StringIO()))

    def test_full_review_detects_changes_in_both_feeds(self):
        self.curl.side_effect = [self.actc, self.atlas] * 2
        self.assertEqual(sources.changes(allow_taxatlas_403=True), [])
        self.reviewed.update(IN="changed", AD="changed")
        self.assertEqual(sources.changes(allow_taxatlas_403=True), ["AD", "IN"])

    def test_hosted_403_skips_only_taxatlas_and_warns(self):
        self.curl.side_effect = [self.actc, b"Forbidden\n403"] * 2
        self.assertEqual(sources.changes(allow_taxatlas_403=True), [])
        self.assertIn("::warning title=Partial tax review::HTTP 403", self.output.getvalue())
        self.assertIn("Compared 1 source records. Skipped 1.", self.output.getvalue())
        self.reviewed.update(IN="changed", XX="removed")
        self.assertEqual(sources.changes(allow_taxatlas_403=True), ["IN", "XX"])

    def test_local_review_and_baseline_require_both_feeds(self):
        self.curl.side_effect = [self.actc, b"Forbidden\n403"] * 2
        with self.assertRaises(sources.FeedForbidden):
            sources.changes()
        with self.assertRaises(sources.FeedForbidden):
            sources.collect()

    def test_other_failures_remain_errors(self):
        self.curl.side_effect = [b"Forbidden\n403"]
        with self.assertRaises(sources.FeedForbidden):
            sources.changes(allow_taxatlas_403=True)
        for bad, error in [
            (b"Not found\n404", RuntimeError),
            (b"invalid\n200", json.JSONDecodeError),
            (response({"countries": []}), KeyError),
            (CalledProcessError(28, "curl"), CalledProcessError),
        ]:
            self.curl.side_effect = [self.actc, bad]
            with self.assertRaises(error):
                sources.changes(allow_taxatlas_403=True)
