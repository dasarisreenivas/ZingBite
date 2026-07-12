# Delivery Partner Portal Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the approved mobile-first delivery partner run console while preserving current delivery APIs, SSE refresh, GPS controls, chat, and earnings behavior.

**Architecture:** Keep `DeliveryDashboard.jsx` as the page boundary for this implementation because the current portal already centralizes delivery state, route helpers, map rendering, and actions there. Add a focused Vitest file that mocks delivery data, Leaflet, SSE, chat, audio, and geolocation so the redesign can be verified without browser-only APIs.

**Tech Stack:** React 19, Vite 8, Vitest 4, Testing Library, axios, lucide-react, React Router 7.

## Global Constraints

- Preserve the existing `/delivery` route protection.
- Preserve `/api/delivery` GET and POST request contracts.
- Preserve the `rider_orders` SSE subscription.
- Preserve GPS simulation and live-location controls.
- Preserve order chat widget integration.
- Preserve availability toggle, active-order status updates, claim flow, completed-trip search, and payout breakdown behavior.
- Do not change backend contracts, delivery-service logic, global theme tokens, unrelated checkout/profile work, or legacy Tomcat files.
- Mobile layout is the primary design target; desktop should expand into a two-column operational workspace.
- Primary actions should use roughly 44px minimum touch targets.

---

### Task 1: Delivery Dashboard Regression Tests

**Files:**
- Create: `zingbite-react/src/pages/DeliveryDashboard.test.jsx`

**Interfaces:**
- Consumes: `DeliveryDashboard` default export from `zingbite-react/src/pages/DeliveryDashboard.jsx`
- Produces: A test suite that verifies the mobile-first shell, availability toggle, run cards, earnings tab, completed-trip search, and chat entry.

- [ ] **Step 1: Write the failing test**

Create `zingbite-react/src/pages/DeliveryDashboard.test.jsx` with:

```jsx
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import DeliveryDashboard from './DeliveryDashboard';

const mocks = vi.hoisted(() => ({
  showAlert: vi.fn(),
  useSSE: vi.fn(),
  chatWidget: vi.fn(({ targetId }) => <div role="dialog">Chat open for {targetId}</div>)
}));

vi.mock('../context/ModalContext', () => ({
  useModal: () => ({ showAlert: mocks.showAlert })
}));

vi.mock('../hooks/useLeaflet', () => ({
  default: () => ({ leafletLoaded: false, leafletError: true, L: null })
}));

vi.mock('../hooks/useSSE', () => ({
  default: (...args) => mocks.useSSE(...args)
}));

vi.mock('../components/ChatWidget', () => ({
  default: (props) => mocks.chatWidget(props)
}));

vi.mock('axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    defaults: {},
    interceptors: {
      request: { use: vi.fn() },
      response: { use: vi.fn() }
    }
  }
}));

const deliveryData = {
  riderStatus: 'Inactive',
  totalEarnings: 315,
  completedCount: 7,
  dailyEarnings: { '2026-07-12': 135 },
  weeklyEarnings: { '2026-W28': 315 },
  available: [
    {
      orderId: 1001,
      formattedId: 'ZB-1001',
      restaurantName: 'Masala House',
      total: 420,
      status: 'PLACED'
    }
  ],
  active: [
    {
      orderId: 2002,
      formattedId: 'ZB-2002',
      restaurantName: 'Tandoori Trail',
      customerName: 'Riya Shah',
      customerId: 77,
      customerAddress: 'Indiranagar, Bengaluru',
      total: 680,
      payment: 'COD',
      status: 'OUT_FOR_DELIVERY',
      gpsProgress: 42,
      gpsCoordinates: '12.9716,77.5946',
      pathLM1: [[12.9716, 77.5946], [12.975, 77.6]]
    }
  ],
  completed: [
    {
      orderId: 3003,
      formattedId: 'ZB-3003',
      restaurantName: 'Dosa Junction',
      customerAddress: 'Koramangala',
      completedAt: '2026-07-12',
      payoutBreakdown: {
        baseFare: 30,
        distanceIncentive: 10,
        surgeIncentive: 5,
        totalCommission: 45
      }
    }
  ]
};

const user = {
  userID: 9,
  userId: 9,
  userName: 'Asha Rider',
  username: 'Asha Rider',
  role: 'delivery_partner',
  riderStatus: 'Inactive'
};

const renderDashboard = () => {
  const logout = vi.fn();
  const updateUser = vi.fn();

  render(
    <MemoryRouter>
      <AuthContext.Provider value={{ user, logout, updateUser, loading: false }}>
        <DeliveryDashboard />
      </AuthContext.Provider>
    </MemoryRouter>
  );

  return { logout, updateUser };
};

describe('DeliveryDashboard mobile-first run console', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    axios.get.mockResolvedValue({ data: deliveryData });
    axios.post.mockResolvedValue({ data: { success: true, riderStatus: 'Active' } });
    global.Audio = vi.fn(() => ({ play: vi.fn().mockResolvedValue(undefined) }));
    Object.defineProperty(global.navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: vi.fn(),
        clearWatch: vi.fn()
      }
    });
  });

  afterEach(() => {
    cleanup();
  });

  test('renders the mobile-first run console shell after delivery data loads', async () => {
    renderDashboard();

    expect(await screen.findByText('Run console')).toBeInTheDocument();
    expect(screen.getByText('Next best action')).toBeInTheDocument();
    expect(screen.getByText('Continue active delivery')).toBeInTheDocument();
    expect(screen.getAllByText('Tandoori Trail').length).toBeGreaterThan(0);
    expect(screen.getByText('Available runs')).toBeInTheDocument();
    expect(screen.getByText('Masala House')).toBeInTheDocument();
  });

  test('availability toggle calls the delivery API and updates visible status', async () => {
    const { updateUser } = renderDashboard();

    fireEvent.click(await screen.findByRole('button', { name: /go active/i }));

    await waitFor(() => expect(axios.post).toHaveBeenCalledWith('/api/delivery', { action: 'toggleAvailability' }));
    expect(updateUser).toHaveBeenCalledWith({ ...user, riderStatus: 'Active' });
    expect(screen.getByText('Active for runs')).toBeInTheDocument();
  });

  test('runs tab exposes active chat and offer acceptance actions', async () => {
    renderDashboard();

    fireEvent.click(await screen.findByRole('button', { name: /chat with customer for zb-2002/i }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Chat open for 2002');

    fireEvent.click(screen.getByRole('button', { name: /accept run zb-1001/i }));
    await waitFor(() => expect(axios.post).toHaveBeenCalledWith('/api/delivery', { action: 'acceptOrder', orderId: 1001 }, { timeout: 15000 }));
  });

  test('earnings tab shows payout summaries and filters completed trips', async () => {
    renderDashboard();

    fireEvent.click(await screen.findByRole('button', { name: /open earnings tab/i }));

    expect(screen.getByText('Payout center')).toBeInTheDocument();
    expect(screen.getByText('Dosa Junction')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Search completed trips...'), { target: { value: 'missing' } });
    expect(screen.getByText('No matching trips')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```powershell
cd zingbite-react
npm.cmd run test:run -- DeliveryDashboard.test.jsx
```

Expected: FAIL because `Run console`, `Next best action`, and the new accessible labels do not exist yet.

- [ ] **Step 3: Commit test red state only if explicitly pausing**

Do not commit a permanently failing test. Continue directly to Task 2 in the same working tree.

### Task 2: Mobile-First Runs View

**Files:**
- Modify: `zingbite-react/src/pages/DeliveryDashboard.jsx`
- Test: `zingbite-react/src/pages/DeliveryDashboard.test.jsx`

**Interfaces:**
- Consumes: existing state, helpers, and handlers in `DeliveryDashboard.jsx`
- Produces: visible strings and labels required by Task 1 tests: `Run console`, `Next best action`, `Continue active delivery`, `Available runs`, `chat with customer for <formattedId>`, and `accept run <formattedId>`

- [ ] **Step 1: Implement the compact header and runs shell**

Replace the current rendered shell from `<div className="delivery-container delivery-premium-shell fade-in page-enter">` through the Runs tab sections with a mobile-first structure that keeps existing handlers:

```jsx
<div className="delivery-container rider-console-shell fade-in page-enter">
  <header className="rider-shift-header">
    <div className="rider-identity">
      <span className="rider-kicker"><Bike size={15} /> ZingBite rider workspace</span>
      <h1>Run console</h1>
      <p>Hi {user?.userName || user?.username || 'Delivery Rider'}, keep the next delivery move clear and quick.</p>
    </div>
    <div className="rider-status-actions">
      <div className="rider-status-pill">
        <span className={`rider-live-dot ${riderStatus === 'Active' ? 'active' : ''}`} />
        <div>
          <span>Availability</span>
          <strong>{riderStatus === 'Active' ? 'Active for runs' : 'Offline'}</strong>
        </div>
      </div>
      <button
        type="button"
        onClick={handleToggleAvailability}
        disabled={toggleLoading}
        className={`rider-primary-action ${riderStatus === 'Active' ? 'online' : ''}`}
      >
        {toggleLoading ? <Loader size={16} className="spin" /> : <Bike size={16} />}
        {riderStatus === 'Active' ? 'Go offline' : 'Go active'}
      </button>
      <button type="button" onClick={handleLogout} className="rider-icon-action" aria-label="Logout">
        <LogOut size={17} />
      </button>
    </div>
  </header>
  <section className="rider-shift-metrics" aria-label="Shift summary">
    <article><span>Shift earnings</span><strong>&#8377;{formatCurrency(data?.totalEarnings)}</strong></article>
    <article><span>Completed</span><strong>{data?.completedCount ?? 0}</strong></article>
    <article><span>Active</span><strong>{activeRuns.length}</strong></article>
    <article><span>Offers</span><strong>{availableRuns.length}</strong></article>
  </section>
  <nav className="rider-segmented-tabs" aria-label="Delivery portal sections">
    <button type="button" aria-label="Open runs tab" className={activeTab === 'tasks' ? 'active' : ''} onClick={() => setActiveTab('tasks')}><Route size={16} /> Runs</button>
    <button type="button" aria-label="Open earnings tab" className={activeTab === 'earnings' ? 'active' : ''} onClick={() => setActiveTab('earnings')}><WalletCards size={16} /> Earnings</button>
  </nav>
</div>
```

- [ ] **Step 2: Implement next-action, active route, active stack, and offers**

Inside the Runs tab, render:

```jsx
<section className="rider-next-action-panel" aria-labelledby="next-best-action-title">
  <span className="rider-kicker"><Sparkles size={15} /> Next best action</span>
  <h2 id="next-best-action-title">{activeMapOrder ? 'Continue active delivery' : availableRuns.length > 0 ? 'Claim a delivery run' : 'Stand by for offers'}</h2>
  <p>{activeMapOrder ? `${activeMapOrder.restaurantName} to ${activeMapOrder.customerName || 'customer'}` : availableRuns.length > 0 ? `${availableRuns.length} run${availableRuns.length === 1 ? '' : 's'} waiting on the offer board.` : 'You are ready. New customer orders will appear here.'}</p>
</section>
```

For active cards, keep `renderRiderStepper(o)` and add:

```jsx
<button type="button" className="rider-chat-action" aria-label={`Chat with customer for ${o.formattedId || o.orderId}`} onClick={() => setActiveChatOrderId(o.orderId)}>
  <MessageSquare size={16} /> Chat
</button>
```

For offer cards, keep `handleClaimRun(o.orderId)` and add:

```jsx
<button disabled={actionLoading === o.orderId} onClick={() => handleClaimRun(o.orderId)} className="rider-accept-run" aria-label={`Accept run ${o.formattedId || o.orderId}`}>
  {actionLoading === o.orderId ? <Loader size={16} className="spin" /> : <><ClipboardCheck size={16} /> Accept run</>}
</button>
```

- [ ] **Step 3: Replace premium CSS with rider console CSS**

In the same `<style>` block, add classes used by the new shell:

```css
.delivery-container.rider-console-shell { max-width: 1180px; margin: 0 auto; padding: 16px; color: #172033; }
.rider-shift-header { background: #111827; border-radius: 8px; color: #fff; display: grid; gap: 18px; grid-template-columns: minmax(0, 1fr) auto; padding: 20px; }
.rider-kicker { align-items: center; color: #991b1b; display: inline-flex; font-size: 0.76rem; font-weight: 900; gap: 8px; letter-spacing: 0; text-transform: uppercase; }
.rider-shift-header .rider-kicker { color: rgba(255,255,255,0.74); }
.rider-shift-header h1 { font-size: clamp(1.85rem, 3vw, 2.7rem); line-height: 1; margin: 8px 0; }
.rider-shift-header p { color: rgba(255,255,255,0.74); margin: 0; max-width: 620px; }
.rider-status-actions { align-items: stretch; display: flex; gap: 10px; justify-content: flex-end; }
.rider-status-pill { align-items: center; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.14); border-radius: 8px; display: flex; gap: 10px; padding: 10px 12px; }
.rider-live-dot { background: #cbd5e1; border-radius: 50%; height: 10px; width: 10px; }
.rider-live-dot.active { background: #22c55e; box-shadow: 0 0 0 6px rgba(34,197,94,0.16); }
.rider-primary-action, .rider-icon-action, .rider-chat-action, .rider-accept-run { align-items: center; border: 0; border-radius: 8px; cursor: pointer; display: inline-flex; font-weight: 900; gap: 8px; justify-content: center; min-height: 44px; padding: 0 14px; }
.rider-primary-action { background: #fff; color: #991b1b; }
.rider-primary-action.online { color: #166534; }
.rider-icon-action { background: rgba(255,255,255,0.08); color: #fff; min-width: 44px; }
.rider-shift-metrics { display: grid; gap: 10px; grid-template-columns: repeat(4, minmax(0,1fr)); margin: 12px 0; }
.rider-shift-metrics article, .rider-next-action-panel, .rider-panel, .rider-route-panel, .rider-run-card, .rider-offer-card, .rider-earnings-card { background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; box-shadow: 0 10px 24px rgba(15,23,42,0.06); }
.rider-shift-metrics article { padding: 14px; }
.rider-shift-metrics span { color: #64748b; display: block; font-size: 0.74rem; font-weight: 900; text-transform: uppercase; }
.rider-shift-metrics strong { color: #111827; display: block; font-size: 1.35rem; margin-top: 4px; }
.rider-segmented-tabs { background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; display: grid; gap: 6px; grid-template-columns: repeat(2,minmax(0,1fr)); margin-bottom: 14px; padding: 6px; position: sticky; top: 8px; z-index: 8; }
.rider-segmented-tabs button { align-items: center; background: transparent; border: 0; border-radius: 6px; color: #64748b; cursor: pointer; display: inline-flex; font-weight: 900; gap: 8px; justify-content: center; min-height: 44px; }
.rider-segmented-tabs button.active { background: #111827; color: #fff; }
.rider-task-grid { display: grid; gap: 14px; grid-template-columns: minmax(0,1.2fr) minmax(320px,0.8fr); }
.rider-next-action-panel, .rider-panel, .rider-route-panel { padding: 16px; }
.rider-chat-action { background: #fff; border: 1px solid #fecdd3; color: var(--brand-red); }
.rider-accept-run { background: var(--brand-red); color: #fff; width: 100%; }
@media (max-width: 820px) { .delivery-container.rider-console-shell { padding: 12px; } .rider-shift-header, .rider-task-grid { grid-template-columns: 1fr; } .rider-status-actions { display: grid; grid-template-columns: 1fr auto; } .rider-status-pill { grid-column: 1 / -1; } .rider-shift-metrics { grid-template-columns: repeat(2,minmax(0,1fr)); } }
```

- [ ] **Step 4: Run test to verify it passes**

Run:

```powershell
cd zingbite-react
npm.cmd run test:run -- DeliveryDashboard.test.jsx
```

Expected: PASS for the delivery dashboard suite.

### Task 3: Earnings View Polish

**Files:**
- Modify: `zingbite-react/src/pages/DeliveryDashboard.jsx`
- Test: `zingbite-react/src/pages/DeliveryDashboard.test.jsx`

**Interfaces:**
- Consumes: `dailyEarningsEntries`, `weeklyEarningsEntries`, `filteredCompletedRuns`, `expandedOrders`, and `searchTerm`
- Produces: visible `Payout center`, `Search completed trips...`, `No matching trips`, and expandable payout details.

- [ ] **Step 1: Update earnings markup**

Replace the earnings tab heading and search input with:

```jsx
<span className="rider-kicker"><WalletCards size={15} /> Payout center</span>
<h2>Payout center</h2>
<input
  type="text"
  placeholder="Search completed trips..."
  value={searchTerm}
  onChange={(e) => setSearchTerm(e.target.value)}
  className="rider-search"
/>
```

Keep the existing daily, weekly, completed count, total earnings, completed trip table, and breakdown values.

- [ ] **Step 2: Add earnings CSS**

Add:

```css
.rider-earnings-grid { display: grid; gap: 14px; grid-template-columns: repeat(3,minmax(0,1fr)); }
.rider-earnings-card { padding: 16px; }
.rider-payout-list { display: grid; gap: 10px; max-height: 220px; overflow: auto; }
.rider-payout-row { align-items: center; border-bottom: 1px solid #e5e7eb; display: flex; justify-content: space-between; padding-bottom: 9px; }
.rider-search { border: 1px solid #cbd5e1; border-radius: 8px; min-height: 44px; padding: 0 14px; width: min(340px,100%); }
@media (max-width: 820px) { .rider-earnings-grid { grid-template-columns: 1fr; } }
```

- [ ] **Step 3: Run test to verify it passes**

Run:

```powershell
cd zingbite-react
npm.cmd run test:run -- DeliveryDashboard.test.jsx
```

Expected: PASS for the delivery dashboard suite.

### Task 4: Verification And Build

**Files:**
- Verify: `zingbite-react/src/pages/DeliveryDashboard.jsx`
- Verify: `zingbite-react/src/pages/DeliveryDashboard.test.jsx`

**Interfaces:**
- Consumes: completed implementation from Tasks 1-3
- Produces: verified delivery dashboard tests and production frontend build.

- [ ] **Step 1: Run focused delivery dashboard tests**

Run:

```powershell
cd zingbite-react
npm.cmd run test:run -- DeliveryDashboard.test.jsx
```

Expected: PASS with all `DeliveryDashboard mobile-first run console` tests passing.

- [ ] **Step 2: Run frontend build**

Run:

```powershell
cd zingbite-react
npm.cmd run build
```

Expected: exit code 0 and Vite production build output.

- [ ] **Step 3: Review diff**

Run:

```powershell
git diff -- zingbite-react/src/pages/DeliveryDashboard.jsx zingbite-react/src/pages/DeliveryDashboard.test.jsx docs/superpowers/plans/2026-07-12-delivery-partner-portal-redesign.md
```

Expected: Diff only includes the delivery portal implementation, delivery dashboard tests, and this plan.

- [ ] **Step 4: Commit implementation**

Stage and commit only delivery redesign files:

```powershell
git add -- docs/superpowers/plans/2026-07-12-delivery-partner-portal-redesign.md zingbite-react/src/pages/DeliveryDashboard.jsx zingbite-react/src/pages/DeliveryDashboard.test.jsx
git commit -m "feat: redesign delivery partner portal"
```

Expected: Commit succeeds without staging unrelated checkout/profile changes.
