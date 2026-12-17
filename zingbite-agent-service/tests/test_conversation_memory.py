import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from agent.conversation_memory import ConversationMemory


class FakeClock:
    def __init__(self):
        self.now = 100.0

    def __call__(self):
        return self.now


def test_conversations_are_isolated_and_expire_on_ttl():
    clock = FakeClock()
    memory = ConversationMemory(ttl_seconds=60, max_sessions=10, clock=clock)

    memory.add_message("sess-a:1", "user", "biryani")
    memory.add_message("sess-b:2", "user", "dosa")

    assert [m["text"] for m in memory.get_history("sess-a:1")] == ["biryani"]
    assert [m["text"] for m in memory.get_history("sess-b:2")] == ["dosa"]

    clock.now += 61.0
    assert memory.get_history("sess-a:1") == []
    assert memory.get_history("sess-b:2") == []
