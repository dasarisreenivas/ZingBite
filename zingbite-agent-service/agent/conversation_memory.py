from collections import OrderedDict
from contextlib import contextmanager
from threading import RLock
from time import monotonic
from models.dst import ZingDST


class ConversationMemory:
    def __init__(self, ttl_seconds=1800, max_sessions=1000, clock=monotonic):
        self.entries = OrderedDict()
        self.ttl_seconds = ttl_seconds
        self.max_sessions = max_sessions
        self.clock = clock
        self.lock = RLock()

    @contextmanager
    def conversation(self, session_id):
        with self.lock:
            self._entry(session_id)
            yield

    def _entry(self, session_id):
        now = self.clock()
        for key in list(self.entries):
            if now - self.entries[key]['updated'] >= self.ttl_seconds:
                del self.entries[key]
        if session_id not in self.entries:
            while self.entries and len(self.entries) >= self.max_sessions:
                self.entries.popitem(last=False)
            if self.max_sessions > 0:
                self.entries[session_id] = {'history': [], 'dst': ZingDST(), 'updated': now}
            else:
                return {'history': [], 'dst': ZingDST(), 'updated': now}
        self.entries.move_to_end(session_id)
        self.entries[session_id]['updated'] = now
        return self.entries[session_id]

    def add_message(self, session_id, sender, text):
        with self.lock:
            history = self._entry(session_id)['history']
            history.append({'sender': sender, 'text': text})
            del history[:-20]

    def get_history(self, session_id):
        with self.lock:
            return list(self._entry(session_id)['history'])

    def get_dst(self, session_id):
        with self.lock:
            return self._entry(session_id)['dst']

    def clear(self, session_id):
        with self.lock:
            self.entries.pop(session_id, None)
