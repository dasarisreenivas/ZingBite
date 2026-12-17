import os

BASE_URL = os.getenv("ZINGBITE_BASE_URL", "http://localhost:8090/zingbite").rstrip("/")
API_LOGIN = BASE_URL + "/api/login"
API_LOGOUT = BASE_URL + "/api/logout"
API_REGISTER = BASE_URL + "/api/register"
API_PAYMENT_VERIFY = BASE_URL + "/api/payment/verify"
API_PAYMENT_WEBHOOK = BASE_URL + "/api/payment/webhook"
API_STREAM = BASE_URL + "/api/stream"
API_ORDER_STREAM = BASE_URL + "/api/order/stream"
WS_BASE_URL = os.getenv(
    "ZINGBITE_WS_BASE_URL",
    BASE_URL.replace("https://", "wss://").replace("http://", "ws://"),
).rstrip("/")
WS_CHAT_ENDPOINT = WS_BASE_URL + "/api/ws/chat"
