"""
What the operator has chosen for the stage display, plus the speaker timer.

This module does not import OpenLP, so it can be tested on its own.
"""
import threading
import time
import uuid

VIEWS = ('auto', 'song', 'speaker', 'clock', 'timer', 'blank')
MAX_MESSAGE_LENGTH = 200
MAX_SECONDS = 24 * 60 * 60


def _seconds(value):
    """Return value as whole seconds, or raise ValueError."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError('seconds must be a number')
    if not -MAX_SECONDS <= value <= MAX_SECONDS:
        raise ValueError('seconds is out of range')
    return int(value)


class StageState:
    """
    The shared state. All methods are safe to call from several web server threads.
    """

    def __init__(self, clock=time.monotonic):
        self._clock = clock
        self._lock = threading.Lock()
        # Lets a page tell a restart of OpenLP apart from an old message
        self._boot = uuid.uuid4().hex
        self._revision = 0
        self._view = 'auto'
        self._message = ''
        self._takeover = True
        self._duration = 30 * 60
        # Seconds left when the timer was last started or stopped. Negative means over time.
        self._remaining = float(self._duration)
        self._started_at = None

    def _remaining_now(self):
        if self._started_at is None:
            return self._remaining
        return self._remaining - (self._clock() - self._started_at)

    def _snapshot(self):
        return {
            'boot': self._boot,
            'revision': self._revision,
            'view': self._view,
            'message': self._message,
            'takeover': self._takeover,
            'timer': {
                'duration': self._duration,
                'remaining': round(self._remaining_now(), 2),
                'running': self._started_at is not None
            }
        }

    def snapshot(self):
        with self._lock:
            return self._snapshot()

    def update(self, changes):
        """
        Change the view, the message or the takeover option. Nothing changes if any value is invalid.
        """
        if not isinstance(changes, dict) or not changes:
            raise ValueError('expected a JSON object')
        unknown = set(changes) - {'view', 'message', 'takeover'}
        if unknown:
            raise ValueError('unknown field: ' + ', '.join(sorted(unknown)))
        if 'view' in changes and changes['view'] not in VIEWS:
            raise ValueError('view must be one of ' + ', '.join(VIEWS))
        if 'message' in changes and not isinstance(changes['message'], str):
            raise ValueError('message must be text')
        if 'takeover' in changes and not isinstance(changes['takeover'], bool):
            raise ValueError('takeover must be true or false')
        with self._lock:
            self._view = changes.get('view', self._view)
            self._message = changes.get('message', self._message).strip()[:MAX_MESSAGE_LENGTH]
            self._takeover = changes.get('takeover', self._takeover)
            self._revision += 1
            return self._snapshot()

    def timer(self, command):
        """
        Control the timer. ``action`` is start, pause, reset, set (a new length) or add (more or less time).
        """
        if not isinstance(command, dict):
            raise ValueError('expected a JSON object')
        action = command.get('action')
        if action not in ('start', 'pause', 'reset', 'set', 'add'):
            raise ValueError('action must be start, pause, reset, set or add')
        if action in ('set', 'add'):
            seconds = _seconds(command.get('seconds'))
            if action == 'set' and seconds <= 0:
                raise ValueError('seconds must be more than 0')
        with self._lock:
            if action == 'start':
                if self._started_at is None:
                    self._started_at = self._clock()
            elif action == 'pause':
                self._remaining = self._remaining_now()
                self._started_at = None
            elif action == 'add':
                self._remaining += seconds
            else:
                if action == 'set':
                    self._duration = seconds
                self._remaining = float(self._duration)
                self._started_at = None
            self._revision += 1
            return self._snapshot()
