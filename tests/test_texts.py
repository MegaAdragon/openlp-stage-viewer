# SPDX-FileCopyrightText: 2026 Dominik Zipperle
# SPDX-License-Identifier: GPL-3.0-or-later
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

ADDON = Path(__file__).resolve().parents[1] / 'plugin' / 'stagecontrol'
sys.path.insert(0, str(ADDON))
from texts import I18N_PATH, load_texts  # noqa: E402


class TestTexts(unittest.TestCase):
    def test_language_choice(self):
        for code, expected in (('de', 'de'), ('de_AT', 'de'), ('en', 'en'), ('en_GB', 'en'), ('fr', 'en'), ('', 'en')):
            with self.subTest(code):
                self.assertEqual(expected, load_texts(code)['language'])

    def test_english_fills_gaps_and_replaces_a_broken_file(self):
        with tempfile.TemporaryDirectory() as folder:
            folder = Path(folder)
            (folder / 'en.json').write_text('{"a": "A", "b": "B"}')
            (folder / 'xx.json').write_text('{"a": "X", "b": "", "other": "Y"}')
            (folder / 'yy.json').write_text('{"a": ')
            self.assertEqual({'a': 'X', 'b': 'B', 'language': 'xx'}, load_texts('xx', folder))
            self.assertEqual({'a': 'A', 'b': 'B', 'language': 'en'}, load_texts('yy', folder))

    def test_every_language_is_complete(self):
        english = json.loads((I18N_PATH / 'en.json').read_text(encoding='utf-8'))
        for path in I18N_PATH.glob('*.json'):
            texts = json.loads(path.read_text(encoding='utf-8'))
            with self.subTest(path.name):
                self.assertEqual(english.keys(), texts.keys())
                for key, text in texts.items():
                    self.assertTrue(text, key)
                    self.assertEqual(re.findall(r'{\w+}', english[key]), re.findall(r'{\w+}', text), key)

    def test_pages_and_code_use_exactly_the_texts_that_exist(self):
        used = set()
        for path in (ADDON / 'static').iterdir():
            source = path.read_text(encoding='utf-8')
            used.update(re.findall(r'data-text(?:-[a-z-]+)?="(\w+)"' if path.suffix == '.html' else r'\bTEXT\.(\w+)',
                                   source))
        plugin = (ADDON / 'stagecontrolplugin.py').read_text(encoding='utf-8')
        used.update(re.findall(r"_texts\(\)\['(\w+)'\]", plugin))
        used.add('about')
        self.assertEqual(set(load_texts('en')), used)


if __name__ == '__main__':
    unittest.main()
