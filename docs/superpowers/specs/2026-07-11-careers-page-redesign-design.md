# Careers Page Redesign Design

## Goal

Redesign the ZingBite careers page into a practical job-portal/dashboard experience while preserving the existing application theme colors and current career portal behavior.

## Scope

Update `zingbite-react/src/pages/CareerPortal.jsx` only unless tests reveal a small supporting change is necessary. Preserve the existing API calls, authentication behavior, OTP simulation, recruiter chat integration, job filtering, application tracking, inbox loading, and pagination behavior.

Do not change global theme tokens, brand colors, backend contracts, route protection, checkout files, or unrelated page styling.

## Recommended Approach

Use an "Operations Hiring Console" direction:

- Replace the marketing-heavy hero treatment with a compact command-center header.
- Keep ZingBite red as the primary action/accent color through the existing CSS variables.
- Make job search, department filters, application counts, and inbox updates feel like dashboard controls.
- Keep the page dense but readable for repeat use.
- Use local assets only for the visual motif, avoiding a remote hero background.

## Page Structure

The redesigned page should keep the current content model but present it more operationally:

1. Header console with title, short context, primary actions, and live portal stats.
2. Sticky segmented navigation for Open Positions, My Applications, and Career Inbox.
3. Open Positions layout with a left filter/process rail and right role list.
4. Role cards with concise metadata, department badges, posted date, location, and clear apply actions.
5. Application tracker with status steps and recruiter chat entry.
6. Inbox cards styled as recruiting activity updates.
7. Application and OTP modals using the same theme surfaces and form styles.

## UX Requirements

- The page must feel practical, structured, and dashboard-like, not like a landing page.
- The first viewport should clearly communicate that this is ZingBite's careers portal.
- Existing theme colors must remain unchanged. New styling should rely on variables such as `--brand-red`, `--bg-card`, `--surface-card`, `--text-primary`, and related existing tokens.
- Interactive controls should keep at least 44px touch targets where practical.
- Text must not overflow buttons, cards, tabs, or modal content on mobile.
- Empty, loading, signed-out, and no-results states must remain visible and understandable.
- Dark theme support should remain compatible with existing theme variables.

## Data And Behavior

No API changes are planned.

The page continues to use:

- `GET /api/careers?action=jobs`
- `GET /api/careers?action=applications`
- `GET /api/careers?action=notifications`
- `POST /api/careers`

Client-side search, department filtering, list pagination, OTP verification, and chat opening behavior should continue to work as they do today.

## Testing

Add focused frontend coverage for the redesigned career portal behavior if no existing career portal tests cover it. The tests should verify:

- Jobs render after the careers jobs API resolves.
- Search or department filtering narrows the visible role list.
- Signed-out users are redirected to login when applying.
- Tab navigation exposes applications or inbox states without breaking the portal shell.

Run the relevant Vitest command and the frontend build before claiming completion.

## Risks

- The current `CareerPortal.jsx` contains a large inline CSS block, so edits should be careful and scoped.
- The working tree already contains unrelated checkout changes; they must not be reverted or included in the careers redesign.
- Visual polish must not override the user's explicit request to keep the existing theme colors.

