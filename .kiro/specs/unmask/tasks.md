# Implementation Plan: Unmask

## Overview

Build a mobile-first static scam-detection web app using Vite, plain JavaScript, HTML, and CSS. The implementation proceeds in layers: project scaffolding → pure detection logic → UI modules → integration wiring → testing. Each step produces runnable, verifiable code before the next begins.

## Tasks

- [x] 1. Scaffold project structure and configure Vite
  - Initialise a Vite project with plain JS template (`npm create vite@latest`)
  - Create the directory layout: `src/`, `tests/`
  - Install dev dependencies: `vitest`, `@vitest/coverage-v8`, `fast-check`, `jsdom`
  - Add `vite.config.js` with the test configuration block (environment: node, coverage for `src/engine.js`, `src/rules.js`, `src/storage.js`, `src/samples.js`)
  - Create stub files for all modules: `src/engine.js`, `src/rules.js`, `src/scanner.js`, `src/renderer.js`, `src/checklist.js`, `src/storage.js`, `src/samples.js`, `src/animation.js`, `src/main.js`
  - _Requirements: 8.1, 8.5_

- [x] 2. Implement the Rule File and Detection Engine
  - [x] 2.1 Implement `src/rules.js` with all six trick rules
    - Export a `rules` array where each entry has: `id`, `severity: "definite"`, `explanation`, and a `match(text)` function returning `Span[]`
    - Implement `Code_Thief`: case-insensitive regex over "OTP", "one-time", "one time", "verification code", "registration code", "one-time PIN"
    - Implement `PIN_Grabber`: case-insensitive regex over "mobile money PIN", "account PIN", "send your PIN", "enter your PIN", "share your PIN", "confirm your PIN"
    - Implement `Fake_Prize`: case-insensitive regex over "you have won", "you've won", "congratulations.*selected", "claim your reward", "claim your prize", "you are a winner", "lucky winner"
    - Implement `Fake_Loan`: case-insensitive regex over "instant loan", "emergency loan", "quick loan", "upfront fee", "processing fee.*loan", "loan.*fee", "borrow.*now"
    - Implement `Friend_in_Trouble`: case-insensitive regex over "it's me.*help", "stranded", "emergency.*send", "urgent.*money", "in trouble.*send", "can you send me", "please help me.*money"
    - Implement `Fake_EcoCash_Link`: extract URLs via regex; for each URL containing "ecocash" (case-insensitive), parse hostname with `new URL()` in try/catch; flag if hostname is not `ecocash.co.zw` or `ecocashholdings.co.zw`
    - Each `match` function wraps its logic in try/catch and returns `[]` on error
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.10, 8.3_

  - [ ]* 2.2 Write property tests for `rules.js` rule schema (Property 1, Property 2)
    - **Property 1: Trick-matched input produces a Finding** — generate arbitrary padding around known trigger phrases; verify each rule's `match` returns a non-empty span array
    - **Property 2: Non-matching input produces no Finding for that rule** — generate strings that do not contain any trigger vocabulary; verify each rule's `match` returns `[]`
    - Annotate each test: `// Feature: unmask, Property 1` and `// Feature: unmask, Property 2`
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8_

  - [x] 2.3 Implement `src/engine.js` with `evaluate(inputText)`
    - Export `evaluate(inputText)`: iterate `rules`, call each `match(inputText)`, collect `Finding` objects for rules with non-empty spans
    - Derive verdict: no findings → `"No_Known_Tricks"`; any `severity: "definite"` finding → `"Unmasked"`; all `severity: "suspicious"` → `"Suspicious"`
    - Return `{ verdict, findings }` — no DOM access, no side effects
    - _Requirements: 2.1, 3.1, 3.2, 3.3, 8.2_

  - [ ]* 2.4 Write property tests for `engine.js` (Properties 3, 4, 5, 7)
    - **Property 3: Legitimate EcoCash URL is not flagged** — generate `https://ecocash.co.zw/...` and `https://ecocashholdings.co.zw/...` with arbitrary paths; assert no `Fake_EcoCash_Link` finding
    - **Property 4: EcoCash lookalike URL is flagged** — generate URLs containing "ecocash" with non-EcoCash hostnames; assert `Fake_EcoCash_Link` finding is present
    - **Property 5: Verdict correctly reflects Finding severity** — generate combinations of definite/suspicious/no Findings; verify verdict derivation rules hold
    - **Property 7: Span offsets correctly identify matched substring** — for inputs that trigger any rule, assert `inputText.slice(span.start, span.end) === span.text` for every span
    - Annotate each test with its property number
    - _Requirements: 2.7, 2.8, 3.1, 3.2, 3.3, 2.2, 2.3, 2.4, 2.5, 2.6, 3.6_

  - [ ]* 2.5 Write unit tests for `engine.js` and `rules.js`
    - For each of the six tricks: one positive test (triggering phrase → Finding with correct `trickName`), one negative test (similar but non-triggering text → no Finding)
    - Case-insensitive tests (e.g. "otp" vs "OTP")
    - Multi-match test: input with two triggering phrases → two spans
    - `Fake_EcoCash_Link`: legitimate domain → no finding; lookalike domain → finding
    - Rule schema validation: every rule has `id`, `severity`, `explanation`, `match` function
    - _Requirements: 2.1–2.8, 8.4_

- [x] 3. Checkpoint — Ensure detection logic tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Implement storage and samples modules
  - [x] 4.1 Implement `src/storage.js`
    - Export `set(key, value)`: write to `localStorage` using key `unmask_checklist_{key}`, value `"1"` for true or `"0"` for false; wrap in try/catch; fail silently
    - Export `get(key)`: read from `localStorage` using same key pattern; return boolean; return `null` on failure; wrap in try/catch
    - _Requirements: 5.4, 5.5, 5.6, 8.8_

  - [ ]* 4.2 Write property tests for `storage.js` (Properties 8, 9)
    - **Property 8: localStorage round-trip preserves checklist state** — generate arbitrary key/value pairs; call `set` then `get`; verify same boolean returned (with mocked localStorage)
    - **Property 9: Checklist storage failure does not throw** — mock `localStorage` to throw; call both `set` and `get`; assert no exception is thrown
    - Annotate each test with its property number
    - _Requirements: 5.4, 5.5, 5.6_

  - [x] 4.3 Implement `src/samples.js`
    - Define an array of at least five entirely fictional sample messages, one per trick type (Code_Thief, PIN_Grabber, Fake_Prize, Fake_Loan, Friend_in_Trouble, Fake_EcoCash_Link)
    - No real company names as endorsements, no real phone numbers, no real personal names
    - Export `nextSample()`: maintain a cursor index, advance and wrap on each call, returning each sample exactly once per cycle
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [ ]* 4.4 Write property test for `samples.js` (Property 10)
    - **Property 10: Sample cycling visits every sample before repeating** — call `nextSample()` N times (N = sample array length); assert all N results are distinct
    - Annotate: `// Feature: unmask, Property 10`
    - _Requirements: 6.3, 6.4_

- [x] 5. Implement renderer and animation modules
  - [x] 5.1 Implement `src/renderer.js`
    - Export `renderResult(result, originalText)`: build result card DOM from an `EngineResult` object and original input string
    - Render verdict heading with correct display text (`"Unmasked: this is a scam"`, `"Suspicious: be careful"`, `"No known tricks found"`)
    - For each Finding, render a card with: trick name, one-sentence explanation, highlighted input excerpt (plain text between spans + `<span class="highlight">` within spans using `start`/`end` offsets)
    - Render "what to do next" section with at least three actionable steps appropriate to the verdict level; for Unmasked and Suspicious include advice to report and not reply/click links
    - For `No_Known_Tricks`, render reminder that user should never share a PIN or code
    - Never emit the word "safe" in any output
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_

  - [ ]* 5.2 Write property test for `renderer.js` (Property 6)
    - **Property 6: Rendered output never contains the word "safe"** — generate arbitrary inputs; call `renderResult`; assert the resulting DOM HTML does not contain the word "safe" (case-insensitive)
    - Use jsdom environment for this test file (`@vitest/environment-jsdom` or inline docblock)
    - Annotate: `// Feature: unmask, Property 6`
    - _Requirements: 3.4_

  - [x] 5.3 Implement `src/animation.js`
    - Export `animateVerdict(cardEl)`: guard against null `cardEl`
    - Check `window.matchMedia('(prefers-reduced-motion: reduce)').matches`
    - If reduced motion: set card to final visible state immediately (no animation)
    - If motion allowed: add class `verdict-reveal` to `cardEl`
    - _Requirements: 4.1, 4.2, 4.3_

- [x] 6. Build the HTML shell and CSS
  - Write `index.html` with semantic landmarks: `<header>`, `<main>`, `<section>` for scanner, result area, and checklist
  - Add `<textarea>` for input, the "Unmask" `<button>`, a "Try an example" `<button>`, the result container (hidden initially), and the checklist section with five labelled checkboxes (in order: Turn on two-step verification, Add a passkey, Add a recovery email, Check linked devices, Never share registration codes), each with a two-sentence how-to instruction
  - Write `src/style.css` with the masquerade-dark theme CSS custom properties, mobile-first single-column layout (max-width 600px, min 360px, `rem`/`%` sizing), `verdict-reveal` keyframe animation, and `prefers-reduced-motion` override
  - Provide visible text labels for all interactive elements; no icon-only controls
  - Meet WCAG AA contrast for all text and interactive elements
  - _Requirements: 1.1, 1.2, 4.3, 5.1, 5.2, 5.3, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

- [x] 7. Implement checklist component and wire entry point
  - [x] 7.1 Implement `src/checklist.js`
    - Export `initChecklist()`: select all checklist `<input type="checkbox">` elements by their `data-id` attribute; for each, call `storage.get(id)` on load to restore state; on change event call `storage.set(id, checked)`
    - Checklist renders from the hardcoded HTML in `index.html` (no dynamic rendering needed)
    - _Requirements: 5.3, 5.4, 5.5, 5.6_

  - [x] 7.2 Implement `src/scanner.js`
    - Export `initScanner()`: attach submit handler to the form
    - On submit: read `inputEl.value.trim()`; if empty, display inline error and return; otherwise call `evaluate(text)`, call `renderResult(result, text)`, call `animateVerdict(cardEl)`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

  - [x] 7.3 Implement `src/main.js`
    - Import and call `initScanner()`, `initChecklist()`, and wire the "Try an example" button to `nextSample()`
    - On "Try an example" click: set `inputEl.value = nextSample()`
    - _Requirements: 1.1, 6.1, 6.3, 6.4_

- [x] 8. Checkpoint — Ensure all unit, property, and integration tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Final integration, bundle verification, and remaining test coverage
  - [x] 9.1 Write renderer unit tests
    - Use jsdom; test that verdict heading text, finding cards, "what to do next" section, and "never share PIN" reminder each appear correctly for all three verdict levels
    - Verify highlight spans are built correctly from known span offsets
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_

  - [ ]* 9.2 Write integration tests for scanner → engine → renderer pipeline
    - Simulate form submit with a known triggering input; assert result card appears in DOM with correct verdict and finding content
    - Simulate submit with empty input; assert inline error shown
    - _Requirements: 1.3, 1.4, 3.1, 3.6_

  - [x] 9.3 Add bundle size CI check
    - Add a `package.json` script `"check:bundle"` that runs `vite build` and then asserts the gzipped total of `dist/` is under 50 KB (use a small Node script or `bundlesize` package)
    - _Requirements: 7.7, 7.8_

- [x] 10. Final checkpoint — Ensure all tests pass and bundle is within size budget
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Implement website age check feature
  - [x] 11.1 Implement `src/domain-age.js` — pure extraction and classification functions
    - Export `registrableDomain(hostname)`: strips subdomains, handles two-part second-level domains (co.zw, co.za, co.uk, etc.)
    - Export `extractDomains(text)`: pure function; extracts registrable domains (up to 3) and link-shortener hosts from pasted message text; filters out email addresses, file-extension tokens; never makes a network call
    - Define `SHORTENERS` set (bit.ly, tinyurl.com, t.co, cutt.ly, is.gd, rb.gy, shorturl.at, tiny.cc, ow.ly, rebrand.ly, goo.gl, wa.me, shorturl.asia)
    - Export `parseRdap(rdapJson)`: pure function; extracts `created`, `expires`, `registrar` from an RDAP JSON response; guards every access with `Array.isArray` and optional chaining; returns nulls rather than throwing
    - Export `ageLevel(created, now?)`: pure function; returns `{ level, days }` where `level` is `'very-new'` (< 30 days), `'new'` (30–179 days), `'older'` (180+ days), or `'unknown'` (null created)
    - Export `describeAge(days)`: pure function; returns a human-readable age string ("today", "4 days ago", "3 months ago", "2 years ago")
    - Export `explainDomain(domain, info, now?)`: pure function; returns `{ level, headline, why, action, details[] }`; danger/warning headline first, plain-words why second, action third; technical facts in `details`; never uses the word "safe"
    - _Requirements: 9.1, 9.5, 9.7, 9.8, 9.9, 9.10, 9.11, 9.13_

  - [x] 11.2 Implement `lookupDomain` and DOM builders in `src/domain-age.js`
    - Export `lookupDomain(domain, opts?)`: async; calls `https://rdap.org/domain/{domain}` with `AbortController` timeout (8 s); `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`; returns `{ ok: true, info }` or `{ ok: false, reason: 'not-found' | 'unavailable' }`; accepts `fetchFn` option for test injection
    - Export `buildExplanation(explained)`: DOM builder; renders headline, why, action paragraphs, then a `<details>` / `<summary>` with the technical facts list; toggles summary label between "Show details" and "Hide details"
    - Export `buildDomainAgeBox(text, opts?)`: DOM builder and async coordinator; returns `null` when no domains found; builds `<section class="domain-age-box">` with heading, shortener note, privacy note, "Check website age" button, and `aria-live="polite"` results container; on button click: disables button, loops through domains, calls `lookupDomain`, maps response to `explainDomain`, applies CSS modifier class, appends result; lookup is triggered only by the button press
    - _Requirements: 9.2, 9.3, 9.4, 9.5, 9.6, 9.11, 9.12, 9.14_

  - [x] 11.3 Write unit tests for `src/domain-age.js`
    - `registrableDomain`: two-part SLD (co.zw, co.uk), regular hostname, bare two-part domain
    - `extractDomains`: URL with scheme, bare domain, www prefix, email address (not extracted), file extension token (not extracted), link shortener (goes to `shorteners`, not `domains`), more than 3 domains (capped at 3)
    - `parseRdap`: well-formed RDAP JSON → correct dates and registrar; missing events → null; malformed entities → null registrar
    - `ageLevel`: 0 days → very-new; 29 days → very-new; 30 days → new; 179 days → new; 180 days → older; null created → unknown
    - `describeAge`: today, 1 day, 59 days, 60 days, 364 days, 730 days
    - `explainDomain`: very-new → 🚨 headline; new → ⚠️ headline; older → neutral headline; unknown → ⚠️ headline; none return "safe"
    - `lookupDomain` (mocked fetch): 200 response → ok:true with parsed info; 404 → ok:false reason:not-found; network error → ok:false reason:unavailable; timeout (abort) → ok:false reason:unavailable
    - _Requirements: 9.3–9.14_

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- The Detection_Engine (`src/engine.js`) and all rule `match` functions are pure — they never touch the DOM, localStorage, or any global side-effect surface
- Property tests use fast-check with a minimum of 100 runs per property (the fast-check default)
- The renderer must never output the word "safe" under any input — Property 6 guards this
- All sample messages must be entirely fictional (no real names, numbers, or company endorsements)
- The bundle size target is under 50 KB gzipped total; Vitest and fast-check are dev-only dependencies and are not included in the bundle

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3"] },
    { "id": 3, "tasks": ["2.4", "2.5"] },
    { "id": 4, "tasks": ["3"] },
    { "id": 5, "tasks": ["4.1", "4.3"] },
    { "id": 6, "tasks": ["4.2", "4.4"] },
    { "id": 7, "tasks": ["5.1", "5.3"] },
    { "id": 8, "tasks": ["5.2"] },
    { "id": 9, "tasks": ["6"] },
    { "id": 10, "tasks": ["7.1", "7.2"] },
    { "id": 11, "tasks": ["7.3"] },
    { "id": 12, "tasks": ["8"] },
    { "id": 13, "tasks": ["9.1", "9.2", "9.3"] },
    { "id": 14, "tasks": ["10"] },
    { "id": 15, "tasks": ["11.1"] },
    { "id": 16, "tasks": ["11.2"] },
    { "id": 17, "tasks": ["11.3"] }
  ]
}
```
