# Careers Page Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the ZingBite careers page into a practical job-portal/dashboard experience while preserving current behavior and theme colors.

**Architecture:** Keep the implementation contained to the React careers portal. Add focused Vitest coverage for the current behavior, then update the existing JSX/CSS in `CareerPortal.jsx` into an operations hiring console without changing API calls or auth flow.

**Tech Stack:** React 19, Vite 8, Vitest, Testing Library, axios, react-router-dom, lucide-react, existing ZingBite CSS variables.

## Global Constraints

- Update `zingbite-react/src/pages/CareerPortal.jsx` only unless tests reveal a small supporting change is necessary.
- Preserve the existing API calls, authentication behavior, OTP simulation, recruiter chat integration, job filtering, application tracking, inbox loading, and pagination behavior.
- Do not change global theme tokens, brand colors, backend contracts, route protection, checkout files, or unrelated page styling.
- The page must feel practical, structured, and dashboard-like, not like a landing page.
- Existing theme colors must remain unchanged. New styling should rely on variables such as `--brand-red`, `--bg-card`, `--surface-card`, `--text-primary`, and related existing tokens.
- Use local assets only for the visual motif, avoiding a remote hero background.
- Run the relevant Vitest command and the frontend build before claiming completion.

---

## File Structure

- Modify: `zingbite-react/src/pages/CareerPortal.jsx`
  - Responsibility: careers portal data loading, filtering, tab state, modals, chat entry, and redesigned dashboard-style presentation.
- Create: `zingbite-react/src/pages/CareerPortal.test.jsx`
  - Responsibility: focused regression tests for roles rendering, search filtering, auth redirect on apply, and tab shell behavior.

---

### Task 1: Career Portal Regression Tests

**Files:**
- Create: `zingbite-react/src/pages/CareerPortal.test.jsx`

**Interfaces:**
- Consumes: `CareerPortal` default export from `./CareerPortal`.
- Consumes: `AuthContext.Provider` from `../context/AuthContext`.
- Produces: tests that verify job loading, filtering, signed-out apply redirect, and application tab rendering.

- [ ] **Step 1: Write the failing test file**

Create `zingbite-react/src/pages/CareerPortal.test.jsx` with this content:

```jsx
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import CareerPortal from './CareerPortal';

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  showAlert: vi.fn()
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mocks.navigate
  };
});

vi.mock('../context/ModalContext', () => ({
  useModal: () => ({ showAlert: mocks.showAlert })
}));

vi.mock('../components/ChatWidget', () => ({
  default: () => <div data-testid="career-chat-widget">Recruiter chat</div>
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

const jobs = [
  {
    id: 1,
    title: 'Delivery Operations Lead',
    department: 'Operations',
    location: 'Bengaluru',
    description: 'Coordinate restaurant handoff, dispatch quality, and rider readiness.',
    postedDate: '2026-07-09'
  },
  {
    id: 2,
    title: 'Frontend Engineer',
    department: 'Engineering',
    location: 'Remote',
    description: 'Build customer and partner portal experiences.',
    postedDate: '2026-07-07'
  }
];

const applications = [
  {
    id: 11,
    jobTitle: 'Delivery Operations Lead',
    department: 'Operations',
    location: 'Bengaluru',
    appliedDate: '2026-07-10',
    status: 'Interview',
    resumeUrl: 'https://example.com/resume.pdf'
  }
];

const notifications = [
  {
    id: 21,
    subject: 'Interview scheduled',
    body: 'Your recruiting conversation is ready.',
    sentDate: '2026-07-10'
  }
];

const mockCareersResponses = () => {
  axios.get.mockImplementation((url) => {
    if (url.includes('action=jobs')) return Promise.resolve({ data: jobs });
    if (url.includes('action=applications')) return Promise.resolve({ data: applications });
    if (url.includes('action=notifications')) return Promise.resolve({ data: notifications });
    return Promise.resolve({ data: [] });
  });
};

const renderCareerPortal = (user = null) => {
  render(
    <MemoryRouter>
      <AuthContext.Provider value={{ user, loading: false }}>
        <CareerPortal />
      </AuthContext.Provider>
    </MemoryRouter>
  );
};

describe('CareerPortal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCareersResponses();
  });

  afterEach(() => {
    cleanup();
  });

  test('renders open roles after the jobs API resolves', async () => {
    renderCareerPortal({ userID: 7, userName: 'Asha', email: 'asha@example.com' });

    expect(await screen.findByRole('heading', { name: /delivery operations lead/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /frontend engineer/i })).toBeInTheDocument();
    expect(screen.getByText(/2 roles match/i)).toBeInTheDocument();
  });

  test('filters visible roles by search text', async () => {
    renderCareerPortal({ userID: 7, userName: 'Asha', email: 'asha@example.com' });

    await screen.findByRole('heading', { name: /delivery operations lead/i });
    fireEvent.change(screen.getByLabelText(/search open roles/i), {
      target: { value: 'frontend' }
    });

    expect(screen.queryByRole('heading', { name: /delivery operations lead/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /frontend engineer/i })).toBeInTheDocument();
    expect(screen.getByText(/1 role matches/i)).toBeInTheDocument();
  });

  test('redirects signed-out users to login when applying', async () => {
    renderCareerPortal(null);

    await screen.findByRole('heading', { name: /delivery operations lead/i });
    fireEvent.click(screen.getAllByRole('button', { name: /apply now/i })[0]);

    expect(mocks.navigate).toHaveBeenCalledWith('/login?redirect=/careers');
  });

  test('shows application tracker content from tab navigation', async () => {
    renderCareerPortal({ userID: 7, userName: 'Asha', email: 'asha@example.com' });

    await screen.findByRole('heading', { name: /delivery operations lead/i });
    fireEvent.click(screen.getByRole('button', { name: /my applications/i }));

    expect(await screen.findByRole('heading', { name: /my applications/i })).toBeInTheDocument();
    expect(screen.getByText(/Interview/i)).toBeInTheDocument();
    const tracker = screen.getByLabelText(/application status for delivery operations lead/i);
    expect(within(tracker).getByText(/Applied/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run tests to verify the new assertions fail**

Run from `D:\ZingBite\zingbite-react`:

```powershell
npm.cmd test -- CareerPortal.test.jsx --runInBand
```

Expected: the command exits non-zero before implementation because the current page does not expose `Search open roles` as a label and does not show `2 roles match` / `1 role matches` result copy.

- [ ] **Step 3: Keep the failing test unchanged**

Do not relax the assertions. The implementation task must add the dashboard copy and accessible search label expected by these tests.

---

### Task 2: Dashboard-Style Career Portal Redesign

**Files:**
- Modify: `zingbite-react/src/pages/CareerPortal.jsx`

**Interfaces:**
- Consumes: existing local constants `HIRING_VALUES`, `HIRING_STEPS`, `STATUS_STEPS`, `CAREERS_HERO_IMAGE`.
- Produces: unchanged `CareerPortal` default export.
- Produces: role result copy in the form `${filteredJobs.length} role matches` or `${filteredJobs.length} roles match`.
- Produces: a search input with accessible label text `Search open roles`.

- [ ] **Step 1: Preserve imports and behavior helpers**

Keep the existing imports, state, effects, fetch functions, application submission, OTP submission, status helpers, and chat integration. Only add small presentation helpers near the existing memoized values:

```jsx
const roleMatchLabel = `${filteredJobs.length} ${filteredJobs.length === 1 ? 'role matches' : 'roles match'}`;
const signedInCandidateName = user?.userName || user?.username || 'Candidate';
```

- [ ] **Step 2: Replace the current inline careers CSS with dashboard styles**

In `CareerPortal.jsx`, replace only the CSS inside `<style>{`...`}</style>` with a dashboard-oriented stylesheet that:

```css
.careers-page {
  width: min(1180px, calc(100% - 32px));
  margin: 24px auto 56px;
}

.careers-console {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(280px, 360px);
  gap: 18px;
  align-items: stretch;
  padding: 22px;
  border-radius: 8px;
  border: 1px solid var(--card-border);
  background: var(--surface-card);
  box-shadow: var(--card-shadow);
}

.careers-console-copy h1 {
  margin: 12px 0 10px;
  color: var(--text-primary);
  font-size: clamp(2rem, 4vw, 3.35rem);
  line-height: 1;
  letter-spacing: 0;
}

.careers-console-copy p,
.career-kpi-card span,
.career-value-card p,
.career-process-item p,
.career-role-card p,
.career-application-card p,
.career-empty-panel p,
.career-email-body {
  color: var(--text-secondary);
  line-height: 1.6;
}

.careers-console-actions,
.career-role-actions,
.career-application-actions,
.career-modal-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.career-primary-action,
.career-secondary-action,
.career-apply-btn,
.career-outline-btn,
.career-ghost-btn,
.career-chat-btn,
.career-load-more {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  border-radius: 8px;
  border: 1px solid transparent;
  padding: 0 16px;
  color: inherit;
  font-size: 0.88rem;
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
  transition: transform 0.22s var(--ease-premium), box-shadow 0.22s var(--ease-premium), background 0.22s var(--ease-premium), border-color 0.22s var(--ease-premium);
}
```

Then complete the stylesheet using only existing theme variables and existing accent colors already present in the file. Keep all cards at `border-radius: 8px`. Include responsive rules at `980px` and `720px` so the console, stats, tabs, content layout, role cards, and modal actions collapse to one column without text overflow.

- [ ] **Step 3: Replace the hero markup with a console header**

Replace the current `<section className="careers-hero"...>` block with:

```jsx
<section className="careers-console" aria-labelledby="careers-page-title">
  <div className="careers-console-copy">
    <span className="careers-eyebrow">
      <Sparkles size={15} /> Careers command center
    </span>
    <h1 id="careers-page-title">Career Portal</h1>
    <p>
      Search open roles, submit verified applications, and track recruiting updates from one structured ZingBite workspace.
    </p>
    <div className="careers-console-actions">
      <button type="button" className="career-primary-action" onClick={() => handleTabChange('jobs')}>
        Explore roles <ArrowRight size={16} />
      </button>
      <button type="button" className="career-secondary-action" onClick={() => handleTabChange('applications')}>
        Track applications <ClipboardCheck size={16} />
      </button>
    </div>
  </div>

  <div className="careers-console-panel" aria-label="Career portal snapshot">
    <div className="career-candidate-strip">
      <span className="career-candidate-avatar">{String(signedInCandidateName).charAt(0).toUpperCase()}</span>
      <div>
        <strong>{user ? signedInCandidateName : 'Guest candidate'}</strong>
        <span>{user ? 'Signed in career workspace' : 'Sign in to track applications'}</span>
      </div>
    </div>
    <img className="careers-rider-image" src={CAREERS_HERO_IMAGE} alt="" loading="lazy" />
  </div>
</section>
```

- [ ] **Step 4: Convert stats and values into dashboard panels**

Keep `careerStats.map` and `HIRING_VALUES.map`, but update class names and copy where needed so the sections read as operational dashboard summaries. The stats section must remain:

```jsx
<section className="careers-kpi-grid" aria-label="Career portal summary">
  {careerStats.map(({ label, value, icon: Icon }) => (
    <div className="career-kpi-card" key={label}>
      <span className="career-stat-icon"><Icon size={20} /></span>
      <span>
        <span className="career-stat-value">{value}</span>
        <span className="career-stat-label">{label}</span>
      </span>
    </div>
  ))}
</section>
```

- [ ] **Step 5: Make search accessible and add result copy**

In the filter panel, change the search label to expose the accessible name while keeping the visible design compact:

```jsx
<label className="career-search-box" htmlFor="career-search">
  <span className="sr-only">Search open roles</span>
  <Search size={17} />
  <input
    id="career-search"
    type="search"
    placeholder="Search title, team, city"
    value={searchTerm}
    onChange={(e) => setSearchTerm(e.target.value)}
  />
</label>
```

In the open roles section header, render the result copy expected by tests:

```jsx
<span className="career-results-meta">
  {roleMatchLabel}
</span>
```

Keep the existing `Showing {visibleJobs.length} of {filteredJobs.length}` information near the list, for example as a small line above role cards.

- [ ] **Step 6: Keep modals, OTP, tabs, and chat behavior intact**

Do not change `handleOpenApplication`, `handleApplyClick`, `handleVerifyAndSubmit`, `handleTabChange`, or the `ChatWidget` props. Confirm all buttons still call the existing handlers.

- [ ] **Step 7: Run focused tests to verify the redesign passes**

Run from `D:\ZingBite\zingbite-react`:

```powershell
npm.cmd test -- CareerPortal.test.jsx --runInBand
```

Expected: PASS, with the four `CareerPortal` tests passing.

---

### Task 3: Build Verification And Review

**Files:**
- Verify: `zingbite-react/src/pages/CareerPortal.jsx`
- Verify: `zingbite-react/src/pages/CareerPortal.test.jsx`

**Interfaces:**
- Consumes: the completed `CareerPortal` implementation and tests from Tasks 1 and 2.
- Produces: verified build output and a review-ready diff.

- [ ] **Step 1: Run the frontend build**

Run from `D:\ZingBite\zingbite-react`:

```powershell
npm.cmd run build
```

Expected: Vite build exits with code 0.

- [ ] **Step 2: Inspect the diff**

Run from `D:\ZingBite`:

```powershell
git diff -- zingbite-react/src/pages/CareerPortal.jsx zingbite-react/src/pages/CareerPortal.test.jsx docs/superpowers/plans/2026-07-11-careers-page-redesign.md
```

Expected: diff only contains the careers redesign, its focused tests, and this plan. Existing unrelated checkout changes remain untouched.

- [ ] **Step 3: Commit the implementation**

Run from `D:\ZingBite`:

```powershell
git add docs/superpowers/plans/2026-07-11-careers-page-redesign.md zingbite-react/src/pages/CareerPortal.jsx zingbite-react/src/pages/CareerPortal.test.jsx
git commit -m "feat: redesign careers portal dashboard"
```

Expected: commit succeeds with only the careers plan, careers page, and careers test file staged.

