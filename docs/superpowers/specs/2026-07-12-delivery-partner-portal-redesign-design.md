# Delivery Partner Portal Redesign Design

## Goal

Redesign the ZingBite delivery partner portal into a mobile-first rider console that makes the next delivery action obvious, keeps live route work readable outdoors, and preserves the current delivery, GPS, chat, SSE, and earnings behavior.

## Scope

Update `zingbite-react/src/pages/DeliveryDashboard.jsx` and add focused frontend tests for the redesigned portal. Supporting test mocks may be added only where needed to cover this page.

Preserve the existing `/delivery` route protection, `/api/delivery` requests, `rider_orders` SSE subscription, GPS simulation and live-location controls, order chat widget integration, availability toggle, active-order status updates, claim flow, completed-trip search, and payout breakdown behavior.

Do not change backend contracts, delivery-service logic, global theme tokens, unrelated checkout/profile work, or legacy Tomcat files.

## Recommended Approach

Use the approved "Mobile-first run console" direction:

- Put availability, current shift performance, and the rider's next best action at the top.
- Make accepted trips and active route work the primary surface.
- Keep the map large when a trip is active, but avoid making the standby state feel empty.
- Present available runs as thumb-friendly offer cards with clear payout and pickup context.
- Keep earnings in a separate tab so riders are not forced through payout history during active delivery work.
- Reduce decorative dashboard styling in favor of dense, bright, high-contrast operational UI.

## Page Structure

The redesigned portal should keep the current data model but reorganize it around delivery work:

1. Compact rider status header with rider name, online/offline state, availability action, shift earnings, active run count, and logout.
2. Sticky segmented navigation for Runs and Earnings.
3. Runs view with a next-action panel that summarizes the highest-priority rider task.
4. Active route panel with route metadata, map, GPS progress slider, simulation control, and real-location control when the active order is out for delivery.
5. Active run stack using large touch targets for status transitions and customer chat.
6. Offer board with claimable delivery cards and strong accept actions.
7. Earnings view with daily payouts, weekly payouts, trip summary, completed-trip search, and expandable payout breakdown rows.

## UX Requirements

- The first viewport should clearly read as the delivery partner portal, not a general admin dashboard.
- Mobile layout is the primary design target; desktop should expand into a two-column operational workspace.
- Primary actions should be easy to hit with one hand, with roughly 44px minimum touch targets.
- Active delivery state should prioritize the next state transition, customer destination, payout/collection amount, chat, and GPS controls.
- Offer cards should expose enough context to accept confidently without exposing customer details before acceptance.
- Empty states should explain what happens next for offline, no active runs, no available offers, no payouts, and no completed trips.
- Loading and access-restricted states must remain clear and accessible.
- Use restrained ZingBite red, green, amber, blue, and neutral colors rather than a one-note palette.
- Text must not overflow buttons, chips, cards, tables, or map overlays on mobile.
- Keep keyboard focus styles and semantic labels for buttons, tabs, search, and controls.

## Data And Behavior

No API changes are planned.

The page continues to use:

- `GET /api/delivery`
- `POST /api/delivery` with `toggleAvailability`
- `POST /api/delivery` with `acceptOrder`
- `POST /api/delivery` with order status updates
- `POST /api/delivery` with GPS progress/location updates
- `GET /api/stream?topic=rider_orders`

The redesign should preserve:

- Availability state from the authenticated user and delivery response.
- Background refresh after SSE events.
- Active and available order pagination.
- Status stepper behavior for accepted, preparing, ready, picked up, out for delivery, and delivered states.
- GPS simulation cleanup and geolocation watcher cleanup.
- Chat widget opening for active accepted orders.
- Completed-order search and payout breakdown expansion.

## Testing

Add `zingbite-react/src/pages/DeliveryDashboard.test.jsx` with focused Vitest and Testing Library coverage. Tests should verify:

- The redesigned mobile-first shell renders after delivery data loads.
- Availability toggle calls the delivery API and updates the visible status.
- Runs tab shows active trips, available offers, and the accept action.
- Earnings tab shows payout summaries and completed-trip search.
- Customer chat remains reachable from an active run card.

Run the targeted delivery dashboard test and the frontend build before claiming implementation complete.

## Risks

- `DeliveryDashboard.jsx` is a large inline-style component, so edits should be scoped and mechanically careful.
- Current working tree has unrelated checkout/profile changes that must not be reverted or included in this redesign.
- Map and geolocation behavior is browser-dependent, so tests should mock `useLeaflet`, `useSSE`, geolocation, and audio rather than depending on real browser APIs.
- Making the interface more mobile-first should not remove useful desktop density for restaurant/ops demos.
