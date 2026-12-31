# SPDX-FileCopyrightText: 2026 Dominik Zipperle
# SPDX-License-Identifier: GPL-3.0-or-later
"""
OpenLP add-on: a stage display whose content the operator chooses.

OpenLP loads this from <data folder>/contrib/plugins/stagecontrol/. It adds these pages to OpenLP's own web server:

    /stagecontrol/          the control page for the operator
    /stagecontrol/display   the page to open on the stage display
"""
import json
import logging
import socket
from functools import lru_cache
from pathlib import Path

from flask import Blueprint, Response, abort, jsonify, request, send_file, send_from_directory
from PyQt5 import QtCore, QtGui

from openlp.core.api import app
from openlp.core.api.lib import login_required
from openlp.core.api.websockets import WebSocketMessage, websocket_send_message
from openlp.core.common.enum import PluginStatus
from openlp.core.common.i18n import LanguageManager
from openlp.core.common.registry import Registry
from openlp.core.common.settings import Settings
from openlp.core.lib.plugin import Plugin, StringContent
from openlp.core.lib.ui import create_action
from openlp.core.state import State
from openlp.core.ui.icons import UiIcons

from .state import StageState
from .texts import load_texts

log = logging.getLogger(__name__)

STATIC_PATH = Path(__file__).resolve().parent / 'static'

stage_state = StageState()
stage_views = Blueprint('stagecontrol', __name__)


@lru_cache(maxsize=None)
def _texts():
    """The texts in OpenLP's language. Like OpenLP itself, this only follows a new language after a restart."""
    return load_texts(LanguageManager.get_language())


def _publish(snapshot):
    """Push the new state to every open page, and return it to the caller."""
    websocket_send_message(WebSocketMessage(plugin='stagecontrol', key='state', value=snapshot))
    return jsonify(snapshot)


def _change(function):
    try:
        return _publish(function(request.get_json(silent=True)))
    except ValueError as error:
        return jsonify({'error': str(error)}), 400


def _network_address():
    """The address other devices use to reach this computer. Connecting a UDP socket sends nothing."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
        try:
            probe.connect(('10.255.255.255', 1))
            return probe.getsockname()[0]
        except OSError:
            return None


@stage_views.route('/stagecontrol/')
def control_page():
    return send_from_directory(str(STATIC_PATH), 'control.html', max_age=0)


@stage_views.route('/stagecontrol/display')
def display_page():
    return send_from_directory(str(STATIC_PATH), 'display.html', max_age=0)


@stage_views.route('/stagecontrol/static/<file>')
def static_file(file):
    return send_from_directory(str(STATIC_PATH), file, max_age=0)


@stage_views.route('/stagecontrol/texts.js')
def texts_script():
    """The texts for the pages, as a script so that they are there before the page is drawn."""
    return Response('const TEXT = {texts};'.format(texts=json.dumps(_texts())), mimetype='text/javascript',
                    headers={'Cache-Control': 'no-cache'})


@stage_views.route('/stagecontrol/api/state')
def get_state():
    return jsonify(stage_state.snapshot())


@stage_views.route('/stagecontrol/api/address')
def get_address():
    return jsonify({'address': _network_address()})


@stage_views.route('/stagecontrol/api/slide/<item_id>/<int:index>')
def get_slide_image(item_id, index):
    """
    The full-size image of a slide in the live item. OpenLP's own API only offers a small preview. This covers images
    and PDF pages, which OpenLP turns into images. The page asks by position, so it cannot ask for any other file.
    """
    item = Registry().get('live_controller').service_item
    if not item or str(item.unique_identifier) != item_id or not item.is_image():
        abort(404)
    path = item.get_frame_path(index)
    if not path or not path.is_file():
        abort(404)
    return send_file(path, max_age=3600)


@stage_views.route('/stagecontrol/api/state', methods=['POST'])
@login_required
def set_state():
    return _change(stage_state.update)


@stage_views.route('/stagecontrol/api/timer', methods=['POST'])
@login_required
def set_timer():
    return _change(stage_state.timer)


# This has to happen before OpenLP's web server answers its first request, so do it on import.
app.register_blueprint(stage_views)
Settings.extend_default_settings({'stagecontrol/status': PluginStatus.Active})


class StageControlPlugin(Plugin):
    """
    Adds the pages above and a menu entry that opens the control page.
    """
    def __init__(self):
        super().__init__('stagecontrol', version='0.1')
        self.weight = -10
        self.icon = UiIcons().desktop
        self.icon_path = self.icon
        State().add_service('stage_control', self.weight, is_plugin=True)
        State().update_pre_conditions('stage_control', self.check_pre_conditions())

    def add_tools_menu_item(self, tools_menu):
        self.open_action = create_action(tools_menu, 'stageControlOpen', text=_texts()['name'],
                                         visible=self.is_active(), statustip=_texts()['menu_tip'],
                                         triggers=self.on_open_triggered)
        tools_menu.addAction(self.open_action)

    def initialise(self):
        super().initialise()
        self.open_action.setVisible(True)

    def finalise(self):
        self.open_action.setVisible(False)
        super().finalise()

    def on_open_triggered(self):
        port = Registry().get('settings').value('api/port')
        QtGui.QDesktopServices.openUrl(QtCore.QUrl('http://localhost:{port}/stagecontrol/'.format(port=port)))

    def set_plugin_text_strings(self):
        self.text_strings[StringContent.Name] = {'singular': _texts()['name'], 'plural': _texts()['name']}
        self.text_strings[StringContent.VisibleName] = {'title': _texts()['name']}

    @staticmethod
    def about():
        return '<strong>{name}</strong><br />{about}'.format(**_texts())
