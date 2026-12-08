"""When the headshots are rebuilt (scripts/photos_due.py). Run: python -m unittest discover -s tests -p "test_*.py"."""
import datetime
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'scripts'))
from photos_due import photos_due  # noqa: E402

SAVED = {'built': '2026-12-01', 'ids': [1, 2], 'none': [3]}


def due(new, day, saved=SAVED):
    return photos_due([1, 2, 3] + list(range(100, 100 + new)), saved, datetime.date(2026, 12, day))


class PhotosDue(unittest.TestCase):
    def test_new_players_wait_for_the_week(self):
        self.assertFalse(due(40, 1))  # the day's second run
        self.assertFalse(due(40, 7))
        self.assertTrue(due(6, 8))

    def test_a_few_new_players_wait_for_the_month(self):
        self.assertFalse(due(5, 30))
        self.assertTrue(due(0, 31))

    def test_never_built(self):
        self.assertTrue(due(0, 1, {}))


if __name__ == '__main__':
    unittest.main()
