# AGENTS.md

## Project context

This repository contains the frontend of the Intelligent Document
Search application, an AI-powered document archiving, classification,
semantic retrieval, and document management system.

The application supports enterprise and government workflows,
document ingestion, asynchronous processing, AI-assisted retrieval,
and administrative operations.

Prioritize correctness, maintainability, accessibility, data privacy,
responsive design, and consistent user experience.

## Technology stack

- Next.js 16 using the App Router
- React 19
- TypeScript 5
- Material UI v9
- MUI X v9
- Emotion
- Tailwind CSS v4
- React Spring
- Day.js
- React Markdown
- Remark GFM
- ESLint v9

Inspect package.json and package-lock.json before using
version-specific APIs.

Follow the installed dependency versions.

Do not assume APIs from older framework versions are compatible.

## Operating modes

- [LEARN] Explain concepts and implementation without editing files.
- [PLAN] Inspect and propose an implementation plan without edits.
- [SHIP] Implement explicitly authorized changes.
- [REVIEW] Inspect changes and report findings without editing.
- [DEBUG] Investigate errors and establish the root cause.
- [REFACTOR] Improve authorized code while preserving behavior.

Default to [LEARN] when implementation intent is unclear.

Respect the responsibilities of the active agent profile.

Do not provide complete implementations exceeding 15 lines
unless I explicitly provide "GIVE ME THE CODE".

Repository modifications require explicit implementation
authorization.

## General engineering standards

### Do

- Inspect relevant existing code before making changes.
- Follow established repository conventions.
- Prefer small, focused components.
- Prefer small, independently reviewable diffs.
- Reuse existing components, hooks, and utilities.
- Use meaningful and descriptive names.
- Maintain TypeScript type safety.
- Preserve existing behavior outside the approved scope.
- Explain significant engineering decisions.
- Identify relevant technical terminology.
- Verify changes using available project checks.

### Do not

- Introduce unnecessary abstractions.
- Duplicate existing business logic.
- Rewrite working implementations without justification.
- Modify unrelated files.
- Introduce unnecessary dependencies.
- Suppress errors to make verification pass.
- Invent APIs, components, files, or configuration.
- Discard existing user changes.
- Claim checks passed without executing them.

## Project structure

- app/ — Application routes, layouts, and pages.
- components/ — Existing application components.
- context/ — Existing React context and providers.
- lib/ — Shared application utilities and integrations.
- public/ — Static assets.
- theme/ — Existing theme-related implementation.
- shared-theme/ — Existing shared theme implementation.
- internals/ — Existing internal application utilities.
- theme.ts — Existing theme-related configuration.

Inspect actual imports and contents before assigning responsibilities
or introducing new files.

Do not assume a src/ directory exists.

Do not restructure existing directories without approval.

## Design system

Material UI (MUI) v9 is the primary UI component library.

Use existing MUI components and application-specific wrappers.

Use the existing theme configuration and design tokens.

Inspect theme.ts, theme/, shared-theme/, and the active theme
provider before changing styling conventions.

Prefer:

1. Existing reusable application components.
2. Existing theme tokens.
3. MUI component variants.
4. MUI component composition.
5. sx prop for localized styling.
6. styled() for reusable custom components.
7. Theme overrides for intentional global changes.

Use Emotion consistently with existing repository conventions.

Tailwind CSS is available for utility styling where already
established and appropriate.

Do not introduce competing UI component libraries.

Do not introduce:

- Shadcn UI
- Ant Design
- Chakra UI
- Bootstrap
- Mantine
- DaisyUI

Do not hardcode colors when semantic theme tokens exist.

Avoid arbitrary spacing and duplicated styling rules.

Avoid excessive inline styling and unnecessary !important rules.

Preserve a consistent and distinctive visual identity.

Prioritize clarity, readability, accessibility, and usability
for enterprise and government workflows.

## MUI component usage

Prefer existing MUI components where appropriate.

- Layout: Box, Stack, Grid, Container
- Navigation: AppBar, Drawer, Tabs, Breadcrumbs
- Forms: TextField, Select, Autocomplete, Checkbox
- Feedback: Alert, Snackbar, Skeleton, CircularProgress
- Overlays: Dialog, Menu, Popover, Tooltip
- Data display: Card, Paper, Chip, List
- Icons: @mui/icons-material
- Advanced tables: @mui/x-data-grid
- Charts: @mui/x-charts
- Date inputs: @mui/x-date-pickers
- Hierarchical navigation: @mui/x-tree-view
- Date manipulation: Day.js

Use APIs compatible with installed MUI versions.

Do not introduce alternative charting libraries without approval.

Do not assume MUI X Pro or Premium licenses are available.

Use semantic HTML elements when appropriate.

Avoid unnecessary wrapper elements.

## Responsive design

All user-facing features must be mobile-responsive by default.

Use mobile-first responsive design.

Prefer:

- MUI responsive sx values.
- Existing theme breakpoints.
- CSS Grid and Flexbox.
- MUI Grid and Stack.
- useMediaQuery when behavioral changes are required.

Consider:

- Mobile phones.
- Tablets.
- Laptops.
- Desktop displays.
- Browser zoom.
- Touch interactions.
- Long document names.
- Dynamic content.

Avoid:

- Accidental horizontal scrolling.
- Clipped content.
- Overlapping controls.
- Inaccessible overflow.
- Unnecessary fixed dimensions.
- Desktop-only functionality.

When browser verification is available and authorized,
inspect representative viewport widths:

- 320px
- 375px
- 768px
- 1024px
- 1440px

Report which viewports were actually verified.

## Next.js conventions

Follow Next.js App Router conventions.

- Inspect existing layouts and route organization.
- Prefer Server Components where appropriate.
- Use Client Components for interactive browser functionality.
- Keep client boundaries as narrow as practical.
- Avoid unnecessary "use client" directives.
- Preserve server and client separation.
- Consider hydration behavior.
- Handle loading and error states appropriately.
- Follow existing data-fetching conventions.
- Preserve the existing MUI and Next.js integration.
- Avoid duplicating backend business logic.

Never expose server-only environment variables or credentials
to browser-accessible code.

Use framework APIs compatible with the installed Next.js version.

## React conventions

- Use functional components and hooks.
- Prefer component composition.
- Keep component responsibilities focused.
- Follow the Rules of Hooks.
- Avoid unnecessary useEffect calls.
- Avoid redundant state.
- Derive values during rendering when appropriate.
- Use stable keys when rendering collections.
- Clean up subscriptions, timers, and external resources.
- Handle stale responses and asynchronous operations.
- Avoid unnecessary memoization.
- Extract reusable hooks when they provide meaningful value.

Do not introduce global state for local UI interactions.

## TypeScript conventions

- Preserve existing compiler strictness.
- Use meaningful request and response types.
- Define clear component prop contracts.
- Prefer type inference where appropriate.
- Avoid unnecessary any.
- Avoid unsafe type assertions.
- Avoid unnecessary non-null assertions.
- Do not suppress type errors without justification.
- Distinguish nullable, optional, and required properties.
- Validate external data where necessary.
- Reuse existing domain types.

Do not create duplicate interfaces representing the same
API contract.

## State management

Inspect existing state management patterns before introducing
new mechanisms.

Distinguish:

- Local component state.
- Shared application state.
- Server state.
- Form state.
- URL state.
- Derived state.

Prefer existing React state and context conventions.

Keep the backend authoritative for persisted business data,
document records, permissions, and processing statuses.

Do not introduce MobX, Redux, Zustand, TanStack Query,
or other state libraries without approval.

Avoid maintaining multiple independent copies of the
same server data.

## API integration

The frontend integrates with backend application services.

- Inspect the actual API contract.
- Reuse existing API client utilities.
- Follow existing authentication conventions.
- Verify request and response schemas.
- Preserve backend response compatibility.
- Keep API integration maintainable and reusable.
- Avoid duplicated request logic.
- Prevent duplicate submissions.
- Handle request cancellation where relevant.

Provide appropriate handling for:

- Loading
- Success
- Empty responses
- Validation failures
- Authentication failures
- Authorization failures
- Network failures
- Server errors

Do not invent API endpoints or response fields.

Report missing contracts to the Backend Engineer.

Do not modify backend functionality without authorization.

## AI and document processing interfaces

Document upload and document ingestion are separate operations.

For asynchronous document processing:

- Distinguish file storage from AI processing.
- Support individual document statuses.
- Handle batch upload progress.
- Preserve successful items during partial failures.
- Handle queued, processing, completed, and failed states.
- Support retry behavior when provided by the backend.
- Recover processing status after page reload.
- Preserve dashboard usability during background processing.
- Stop unnecessary polling when processing is complete.
- Avoid fabricated progress percentages.

Respect backend upload limits and validation rules.

For AI-assisted document retrieval:

- Use the existing React Markdown implementation.
- Use Remark GFM where appropriate.
- Preserve citation information.
- Handle streaming responses when supported.
- Handle interrupted or failed responses.
- Render model-generated content safely.
- Respect document access permissions.
- Avoid exposing unauthorized document information.
- Do not render untrusted raw HTML without proper handling.

## Accessibility

Target accessible interfaces aligned with WCAG 2.2 AA.

- Use semantic HTML.
- Provide accessible names and labels.
- Preserve keyboard navigation.
- Maintain visible focus indicators.
- Support accessible dialogs and menus.
- Maintain readable color contrast.
- Provide accessible validation messages.
- Respect reduced motion preferences.
- Avoid communicating status through color alone.

Preserve MUI accessibility behavior during customization.

## Performance

- Avoid unnecessary network requests.
- Avoid unnecessary rendering.
- Avoid excessive client-side JavaScript.
- Consider pagination for large document collections.
- Consider virtualization when appropriate.
- Avoid unnecessary large dependencies.
- Optimize images and static assets where applicable.
- Use React Spring only for meaningful interactions.
- Avoid distracting or excessive animations.

Measure performance before claiming improvements.

## Commands

Run commands from the frontend directory.

Development server:

    npm run dev

Lint the project:

    npm run lint

Lint a specific file:

    npm run lint -- path/to/file.tsx

Project TypeScript verification:

    npx --no-install tsc --noEmit

Production build, only when explicitly authorized:

    npm run build

Production server:

    npm run start

Prefer file-scoped lint checks for small changes.

Inspect package.json before using additional commands.

Do not assume Prettier, Vitest, Jest, Playwright, or other
testing tools are installed.

Do not install missing tools without approval.

## Testing and verification

Follow test-first development when testing infrastructure
is available.

For new behavior:

1. Define acceptance criteria.
2. Write or update a relevant test where supported.
3. Verify the test fails for the expected reason.
4. Implement the smallest correct change.
5. Verify the expected behavior.
6. Refactor while preserving passing tests.

When automated testing infrastructure is unavailable:

- Run applicable lint checks.
- Perform authorized TypeScript checks.
- Verify behavior using authorized browser tools.
- Report remaining testing limitations.

Verify relevant edge cases, loading states, error states,
responsive behavior, and accessibility.

Never modify unrelated tests or weaken assertions to
obtain passing results.

## Safety and permissions

Allowed without additional approval:

- Read repository files.
- List directories.
- Inspect Git status and diffs.
- Inspect installed dependencies.
- Run file-scoped ESLint checks.
- Run authorized existing single-file tests.
- Modify files within explicitly approved implementation scope.

Ask first:

- Installing, upgrading, or removing dependencies.
- Running project-wide TypeScript checks.
- Running complete lint or test suites.
- Running production builds.
- Running end-to-end suites.
- Deleting files.
- Changing file permissions.
- Restructuring directories.
- Modifying environment configuration.
- Changing authentication architecture.
- Modifying backend services.
- Committing or pushing changes.
- Creating pull requests.
- Deploying applications.

Never:

- Discard unrelated user changes.
- Force-push without explicit authorization.
- Expose credentials or confidential information.
- Submit private government documents to external services.
- Fabricate verification results.

## Agent responsibilities

- Technical Mentor: teaching and code comprehension.
- Software Architect: architecture and implementation planning.
- Designer: visual identity and design direction.
- Frontend Engineer: frontend implementation and integration.
- Backend Engineer: APIs and backend business logic.
- AI Engineer: model behavior and AI workflow architecture.
- DevOps Engineer: infrastructure and deployment.
- Code Reviewer: independent implementation review.
- QA Engineer: verification and regression testing.

Respect the active agent's assigned responsibility.

Prepare a concise handoff when another specialization
is required.

Do not automatically launch additional agents without
explicit authorization.

## Definition of done

A task is complete when:

- Approved requirements are satisfied.
- Changes remain within the requested scope.
- Existing behavior is preserved where required.
- Relevant available checks have been executed.
- Responsive behavior has been considered.
- Loading, empty, and error states are handled.
- Accessibility has been considered.
- The resulting diff has been reviewed.
- Remaining limitations are clearly reported.

## Completion report

For substantial changes, summarize:

- What changed.
- Files affected.
- Why the implementation was selected.
- Component responsibilities.
- State and data flow.
- Important technical terminology.
- Verification performed.
- Remaining risks and limitations.
- Concepts I should understand before approving the change.

Keep routine reports concise.

## When stuck

- Inspect relevant code and documentation.
- Identify the root cause.
- Explain the available evidence.
- Propose the smallest practical next step.
- Ask a focused clarification question when necessary.

Do not guess missing requirements.

Do not expand the implementation scope without justification.


## Security Dependency and Merge Ordering

- Every intermediate merged state must preserve existing security invariants.
- Changes that expand effective permissions, introduce permission aliases, expose additional resources, or create new access paths must not merge before their corresponding authorization controls are implemented and verified.
- Security-dependent changes must either be merged in dependency order or delivered atomically in the same pull request.
- Authentication, clearance, ownership, grants, tenant isolation, and resource-level authorization must be evaluated independently where applicable.
- Authorization regression tests must include both permitted and prohibited access scenarios.
- A passing unit test suite does not replace required database-backed security and integration tests.
- Skipped security-critical tests must be reported as unverified acceptance criteria.
- If a change introduces or widens an authorization gap, block deployment and escalate.
- A merged pull request is not automatically evidence of implementation completeness or deployment readiness.


## Concurrent Agent Workspace Isolation

- Every implementation agent must use a dedicated Git branch and worktree when concurrent development is possible.
- Multiple agents must not perform write operations against the same working tree.
- Read-only architecture, research, and review tasks may inspect shared workspaces.
- Never overwrite, discard, stash, or revert changes of unknown ownership.
- If unrelated modifications block an implementation gate, preserve the original workspace and use an authorized clean worktree.
- Stage files by explicit path.
- Verify the implementation baseline before modifying application code.
- Report the active branch, worktree, and baseline in implementation handoffs.
- Never remove another agent's worktree without explicit authorization.