import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from agent.context import AgentContext
from agent.conversation_memory import ConversationMemory
from agent.dialogue_manager import DialogueManager
from agent.orchestrator import AgentOrchestrator
from models.dst import ZingDST
from nlp.intent import ZingIntentClassifier
from nlp.ner import ZingNER
from nlp.nlg import ZingNLG
from nlp.sentiment import ZingSentimentAnalyzer
from tools.base import AgentTool
from tools.cart_tool import CartTool
from tools.demand_tool import DemandForecastTool
from tools.eta_tool import ETATool
from tools.fraud_tool import FraudScanTool
from tools.navigate_tool import NavigationTool


def test_ner_does_not_confuse_price_or_order_id_with_quantity_or_non_veg_with_veg():
    ner = ZingNER()
    ner.update_dictionary(["paneer biryani", "chicken biryani"], ["indian"], ["spice garden"])

    price_entities = ner.extract_entities("find non-veg biryani under 300")
    assert price_entities["PRICE"] == [300]
    assert price_entities["QUANTITY"] == []
    assert price_entities["DIETARY"] == ["non-veg"]

    order_entities = ner.extract_entities("track order ZB-42")
    assert order_entities["ORDER_ID"] == [42]
    assert order_entities["QUANTITY"] == []


def test_dst_resets_quantity_when_food_item_changes_without_explicit_quantity():
    ner = ZingNER()
    ner.update_dictionary(["paneer biryani", "masala chai"], ["indian"], ["spice garden"])
    dst = ZingDST()

    dst.update("ORDER_FOOD", ner.extract_entities("add 3 paneer biryani"))
    assert dst.state["quantity"] == 3
    assert dst.state["food_item"] == "paneer biryani"

    dst.update("ORDER_FOOD", ner.extract_entities("add masala chai"))
    assert dst.state["food_item"] == "masala chai"
    assert dst.state["quantity"] == 1


def test_navigation_tool_prefers_super_admin_over_admin():
    tool = NavigationTool()
    res = tool.execute({"destination": "super-admin"}, AgentContext(role="super_admin"))
    assert res.action == "NAVIGATE"
    assert res.payload == "/super-admin"


def test_intent_classifier_recognizes_refresh_tracking_quick_action():
    clf = ZingIntentClassifier()
    intent, _ = clf.predict("Refresh tracking")
    assert intent == "TRACK_ORDER"


def test_orchestrator_routes_checkout_to_navigation_and_handles_tool_errors():
    class FailingTool(AgentTool):
        def name(self) -> str:
            return "OrderTracker"

        def description(self) -> str:
            return "Failing test tool"

        def execute(self, params: dict, context: AgentContext):
            raise RuntimeError("boom")

    ner = ZingNER()
    dm = DialogueManager(ner, ZingIntentClassifier(), ZingSentimentAnalyzer())
    orchestrator = AgentOrchestrator(dm, ZingNLG(), [NavigationTool(), FailingTool()], ConversationMemory())

    checkout_res = orchestrator.process_message("sess-1", "checkout now", AgentContext(user_id=1))
    assert checkout_res["action"] == "NAVIGATE"
    assert checkout_res["payload"] == "/checkout"

    err_res = orchestrator.process_message("sess-1", "track order 42", AgentContext(user_id=1))
    assert err_res["payload"]["status"] == "error"
    assert err_res["payload"]["reason"] == "tool_execution_error"


def test_fraud_tool_ignores_nan_coordinates(monkeypatch):
    import pandas as pd
    from contextlib import nullcontext

    class DummyEngine:
        def connect(self):
            return nullcontext(object())

    monkeypatch.setenv("ZINGBITE_AGENT_ENABLE_MOCKS", "false")
    tool = FraudScanTool(db_url="")
    tool.engine = DummyEngine()
    monkeypatch.setattr(
        pd,
        "read_sql",
        lambda *_args, **_kwargs: pd.DataFrame([
            {"userid": 1, "USERNAME": "alice", "EMAIL": "a@example.com", "ADDRESS": "A", "latitude": float("nan"), "longitude": float("nan")},
            {"userid": 2, "USERNAME": "bob", "EMAIL": "b@example.com", "ADDRESS": "B", "latitude": float("nan"), "longitude": float("nan")},
        ]),
    )
    fraud_res = tool.execute({}, AgentContext(user_id=99, role="super_admin"))
    assert fraud_res.card_type == "fraud_alert"
    assert fraud_res.card_data["clusters"] == []

    ctx = AgentContext(user_id=1, role="restaurant_admin", cart_items=["bad", {"name": "Tea", "price": "bad", "quantity": "x"}])
    assert len(ctx.cart_items) == 1

    cart_res = CartTool(db_url="").execute({"action_type": "view"}, ctx)
    assert cart_res.action == "NAVIGATE"
    assert cart_res.card_data["total"] == 0.0

    eta_res = ETATool(ml_service_url="").execute({"distance": "invalid", "prepTime": None}, ctx)
    assert eta_res.payload["etaMinutes"] > 0

    monkeypatch.setenv("ZINGBITE_AGENT_ENABLE_MOCKS", "true")
    demand_res = DemandForecastTool(db_url="", ml_service_url="").execute({"restaurant_id": "spice garden"}, ctx)
    assert demand_res.card_type == "demand_forecast"
    assert len(demand_res.card_data["forecasts"]) == 2
    assert math.isfinite(demand_res.card_data["forecasts"][0]["predictedQuantity"])
