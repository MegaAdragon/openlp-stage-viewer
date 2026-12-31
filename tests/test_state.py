# SPDX-FileCopyrightText: 2026 Dominik Zipperle
# SPDX-License-Identifier: GPL-3.0-or-later
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'plugin' / 'stagecontrol'))
from state import StageState  # noqa: E402


class TestStageState(unittest.TestCase):
    def setUp(self):
        self.now = 100.0
        self.state = StageState(clock=lambda: self.now)

    def left(self):
        return self.state.snapshot()['timer']['remaining']

    def test_update_changes_only_what_is_given(self):
        self.state.update({'view': 'song', 'message': ' Hi '})
        after = self.state.update({'view': 'clock'})
        self.assertEqual(('clock', 'Hi'), (after['view'], after['message']))
        self.assertEqual(2, after['revision'])

    def test_invalid_update_changes_nothing(self):
        before = self.state.snapshot()
        for bad in (None, [], {}, {'view': 'x'}, {'view': []}, {'view': 'song', 'message': 3}, {'a': 1}):
            with self.subTest(bad), self.assertRaises(ValueError):
                self.state.update(bad)
        self.assertEqual(before, self.state.snapshot())

    def test_timer_runs_pauses_and_goes_over_time(self):
        self.state.timer({'action': 'set', 'seconds': 60})
        self.state.timer({'action': 'start'})
        self.now += 20
        self.state.timer({'action': 'start'})  # a second start must not restart it
        self.assertEqual(40, self.left())
        self.state.timer({'action': 'pause'})
        self.now += 500
        self.assertEqual(40, self.left())
        self.state.timer({'action': 'start'})
        self.now += 50
        self.assertEqual(-10, self.left())
        self.state.timer({'action': 'add', 'seconds': 60})
        self.assertEqual(50, self.left())
        after = self.state.timer({'action': 'reset'})
        self.assertEqual({'duration': 60, 'remaining': 60, 'running': False}, after['timer'])

    def test_invalid_timer_commands(self):
        for bad in (None, {}, {'action': 'x'}, {'action': 'set'}, {'action': 'set', 'seconds': 0},
                    {'action': 'add', 'seconds': '5'}, {'action': 'add', 'seconds': float('nan')},
                    {'action': 'set', 'seconds': True}):
            with self.subTest(bad), self.assertRaises(ValueError):
                self.state.timer(bad)


if __name__ == '__main__':
    unittest.main()
