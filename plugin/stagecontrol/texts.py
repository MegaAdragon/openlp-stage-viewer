# SPDX-FileCopyrightText: 2026 Dominik Zipperle
# SPDX-License-Identifier: GPL-3.0-or-later
"""
The add-on's own text. OpenLP's translations do not cover add-ons, so each language is a file in the i18n folder.

This module does not import OpenLP, so it can be tested on its own.
"""
import json
import logging
from pathlib import Path

log = logging.getLogger(__name__)

I18N_PATH = Path(__file__).resolve().parent / 'i18n'


def load_texts(language, folder=I18N_PATH):
    """
    Return all texts for an OpenLP language code such as 'de' or 'pt_BR'. English fills in whatever is missing.
    """
    texts = json.loads((folder / 'en.json').read_text(encoding='utf-8'))
    texts['language'] = 'en'
    for code in (language, language.split('_')[0]):
        path = folder / '{code}.json'.format(code=code)
        if not path.is_file():
            continue
        try:
            translated = json.loads(path.read_text(encoding='utf-8'))
            texts.update({key: text for key, text in translated.items() if key in texts and text})
            texts['language'] = code.replace('_', '-')
            break
        except (OSError, ValueError, AttributeError):
            log.exception('Could not read %s', path)
    return texts
