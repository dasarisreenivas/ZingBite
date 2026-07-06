# Deployment

GitHub Pages is not a valid production target for ZingBite after the microservices migration. The React app is stateful and expects same-origin HTTP APIs, Server-Sent Events, and WebSocket upgrades under `/zingbite/api/**` and `/zingbite/ws/**`; a static Pages origin cannot serve or proxy those backend calls.

Pushes to `master` now publish a backend-capable gateway image to GitHub Container Registry:

```text
ghcr.io/<owner>/<repo>/gateway-service:latest
ghcr.io/<owner>/<repo>/gateway-service:<short-sha>
```

The image builds `zingbite-react`, bundles the resulting SPA into `gateway-service`, and serves it at `/zingbite`. Runtime traffic stays on the gateway origin:

- Browser route: `/zingbite`
- REST and SSE routes: `/zingbite/api/**`
- WebSocket routes: `/zingbite/api/ws/**` and `/zingbite/ws/**`

Run the backing microservices and Redis alongside the gateway. `PORT` takes precedence for platform-managed runtimes; otherwise the gateway uses `ZINGBITE_GATEWAY_PORT` and finally falls back to `8090`. Local defaults still point to `localhost`, but hosted deployments should set these service URLs as needed:

Set `ZINGBITE_ALLOWED_ORIGIN` or `ZINGBITE_ALLOWED_ORIGINS` on the WebSocket-owning services to the public gateway origin, for example `https://app.example.com`.

```text
PORT
ZINGBITE_GATEWAY_PORT
ZINGBITE_ALLOWED_ORIGIN
ZINGBITE_ALLOWED_ORIGINS
ZINGBITE_REDIS_HOST
ZINGBITE_REDIS_PORT
ZINGBITE_AUTH_SERVICE_URL
ZINGBITE_ORDERS_SERVICE_URL
ZINGBITE_RESTAURANT_SERVICE_URL
ZINGBITE_AI_SERVICE_URL
ZINGBITE_DELIVERY_SERVICE_URL
ZINGBITE_CAREERS_SERVICE_URL
ZINGBITE_WISHLIST_SERVICE_URL
ZINGBITE_REVIEWS_SERVICE_URL
ZINGBITE_RECOMMENDATIONS_SERVICE_URL
ZINGBITE_NOTIFICATIONS_SERVICE_URL
ZINGBITE_PAYMENT_SERVICE_URL
ZINGBITE_ADMIN_SERVICE_URL
ZINGBITE_ANALYTICS_SERVICE_URL
ZINGBITE_SURGE_PRICING_SERVICE_URL
ZINGBITE_ROUTING_SERVICE_URL
ZINGBITE_GROUP_ORDER_SERVICE_URL
ZINGBITE_GROUP_ORDER_WS_URL
ZINGBITE_CHAT_SERVICE_URL
ZINGBITE_CHAT_WS_URL
```
