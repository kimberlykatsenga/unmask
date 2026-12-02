# Design Document

## Overview

Unmask is a mobile-first static web application built with Vite, plain JavaScript, HTML, and CSS. It runs entirely in the browser: no server, no network requests, no external dependencies at runtime. Users paste a suspicious message or URL, tap "Unmask", and receive an immediate verdict produced by a rule-based detection engine. The app also provides a WhatsApp security checklist (with localStorage persistence) and sample messages that pre-populate the input so first-time visitors can try it without composing their own text.

The design is organised around three hard boundaries:

1. **Detection logic is pure** — the Detection_Engine is a pure function that takes a string and returns a structured result. It has no DOM access and can be exercised by unit tests without a browser.
2. **Rules live in one file** — `src/rules.js` is the sole source of trick patterns. UI code never contains pattern literals.
3. **No data leaves the browser** — no analytics, no fetch calls, no localStorage use beyond checklist tick state.

---

## Architecture

### High-Level Module Graph

```mermaid
graph TD
    HTML[index.html] --> Main[src/main.js]
    Main --> Scanner[src/scanner.js]
    Main --> Checklist[src/checklist.js]
    Main --> Samples[src/samples.js]
    Scanner --> Engine[src/engine.js]
    Engine --> Rules[src/rules.js]
    Scanner --> Renderer[src/renderer.js]
    Renderer --> DomainAge[src/domain-age.js]
    Checklist --> Storage[src/storage.js]
    DomainAge -->|"only domain name, on button press"| RDAP[(rdap.org)]
```

### Module Responsibilities

| Module | Responsibility |
|--------|---------------|
| `index.html` | Shell HTML with semantic landmarks, inline critical CSS reset |
| `src/main.js` | Entry point; wires DOM event listeners to Scanner, Checklist, Samples |
| `src/engine.js` | Pure detection logic — accepts a string, returns `{ verdict, findings }` |
| `src/rules.js` | Rule data array; no logic, only data |
| `src/scanner.js` | Reads input value, calls engine, calls renderer, owns form state |
| `src/renderer.js` | Builds and injects DOM from a verdict result; handles highlight spans |
| `src/domain-age.js` | Extracts website names from message text; on button press, looks up each name via RDAP and renders a danger/warning/neutral result card |
| `src/checklist.js` | Renders checklist items, manages tick events, delegates to storage |
| `src/storage.js` | Thin wrapper around `localStorage` with graceful fallback |
| `src/samples.js` | Holds sample message array, implements cycling/selection logic |
| `src/animation.js` | Applies CSS reveal animation to verdict card; respects `prefers-reduced-motion` |

### Build and Deployment

- **Build tool**: Vite (zero-config static build, ES module bundling)
- **Output**: `dist/` directory containing one HTML file, one bundled JS file, one CSS file, and any inlined SVG assets
- **Deployment target**: Any static host (Netlify, Vercel, GitHub Pages, Cloudflare Pages) — no server-side runtime
- **External CDN**: None. All assets are bundled at build time per Requirement 8.8
- **Bundle size target**: Under 50 KB gzipped total to satisfy the 3-second load on 1 Mbps (Requirement 7.7)

---

## Components and Interfaces

### Detection Engine (`src/engine.js`)

The engine exposes a single exported function:

```js
/**
 * Evaluate inputText against all rules.
 * @param {string} inputText  Raw pasted string from the user.
 * @returns {EngineResult}
 */
export function evaluate(inputText) { … }
```

**EngineResult shape:**

```ts
{
  verdict: "Unmasked" | "Suspicious" | "No_Known_Tricks",
  findings: Finding[]
}
```

**Finding shape:**

```ts
{
  trickName: string,          // e.g. "Code_Thief"
  explanation: string,        // one-sentence plain-language description from the rule
  spans: Array<{ start: number, end: number, text: string }>
}
```

The engine iterates the rules array in order. For each rule it runs the rule's `match` function against `inputText` and collects `spans`. If `spans.length > 0` a Finding is created. After collecting all findings the verdict is derived (see Verdict Logic below). The engine never reads from or writes to the DOM, localStorage, or any global side-effect surface.

### Rule File (`src/rules.js`)

```js
export const rules = [
  {
    id: "Code_Thief",
    severity: "definite",
    explanation: "This message is trying to steal a one-time code or PIN used to verify your identity.",
    match(text) { … }   // returns Array<Span> or []
  },
  // …
]
```

**Rule object schema:**

| Field | Type | Description |
|-------|------|-------------|
| `id` | `string` | Trick name matching glossary (e.g. `"Fake_Prize"`) |
| `severity` | `"definite" \| "suspicious"` | Controls verdict level |
| `explanation` | `string` | One sentence shown in the Finding card |
| `match` | `(text: string) => Span[]` | Pure function; returns all matching spans |

A `Span` is `{ start: number, end: number, text: string }` where `start`/`end` are character offsets in the original input.

**Per-trick matching strategy:**

| Trick | Match approach |
|-------|---------------|
| `Code_Thief` | Case-insensitive regex over: "OTP", "one-time", "one time", "verification code", "registration code", "one-time PIN" |
| `PIN_Grabber` | Case-insensitive regex over: "mobile money PIN", "account PIN", "send your PIN", "enter your PIN", "share your PIN", "confirm your PIN" |
| `Fake_Prize` | Case-insensitive regex over: "you have won", "you've won", "congratulations.*selected", "claim your reward", "claim your prize", "you are a winner", "lucky winner" |
| `Fake_Loan` | Case-insensitive regex over: "instant loan", "emergency loan", "quick loan", "upfront fee", "processing fee.*loan", "loan.*fee", "borrow.*now" |
| `Friend_in_Trouble` | Case-insensitive regex over: "it's me.*help", "stranded", "emergency.*send", "urgent.*money", "in trouble.*send", "can you send me", "please help me.*money" |
| `Fake_EcoCash_Link` | URL extraction via regex; for each URL containing "ecocash" (case-insensitive), check hostname against `EcoCash_Domain` whitelist |

**EcoCash_Domain whitelist** (Requirement 2.7–2.8):
- `ecocash.co.zw`
- `ecocashholdings.co.zw`

URL extraction uses a regex that matches `http(s)://` and bare `www.` patterns. Hostname parsing uses `new URL()` with a try/catch; malformed URLs are skipped.

### Scanner Component (`src/scanner.js`)

Owns the input area and "Unmask" button. On form submit:
1. Reads `inputEl.value.trim()`
2. If empty, renders inline error (Requirement 1.3); returns
3. Calls `evaluate(text)` from engine
4. Calls `renderResult(result, text)` from renderer
5. Calls `animateVerdict()` from animation module

### Renderer (`src/renderer.js`)

```js
export function renderResult(result, originalText) { … }
```

Builds the result card DOM entirely from a `EngineResult` object and the original input text. Never mutates global state. Responsibilities:

- Renders verdict heading with correct level text
- For each Finding renders a card with: trick name, explanation, highlighted input excerpt
- Builds "what to do next" section based on verdict level (Requirement 3.7–3.8)
- Renders the "never safe" reminder for `No_Known_Tricks` (Requirement 3.5)
- **Never** emits the word "safe" in any output (Requirement 3.4)

**Highlight rendering**: Given `originalText` and a list of `spans`, the renderer builds a `<span>` sequence by slicing the text between spans (plain) and within spans (highlighted with `class="highlight"`).

### Checklist Component (`src/checklist.js`)

Renders five hardcoded items (Requirement 5.1) in order. Each item gets a `<label>` with a `<input type="checkbox">`. On tick change, calls `storage.set(itemId, checked)`. On load, calls `storage.get(itemId)` to restore state.

### Storage Module (`src/storage.js`)

```js
export function set(key, value) { … }   // try/catch; silent on failure
export function get(key) { … }          // returns null on failure
```

Both functions wrap `localStorage` in try/catch. If `localStorage` throws (private browsing, storage quota, security policy) the functions fail silently, satisfying Requirement 5.6.

### Samples Module (`src/samples.js`)

```js
export function nextSample() { … }   // returns a sample message string
```

Internally maintains a cursor index. Each call advances the cursor and wraps around, ensuring the user cycles through every sample before repeating (Requirement 6.4). The array contains at least five entries, one per Trick type (Requirement 6.2). All messages are entirely fictional (Requirement 6.5).

### Animation Module (`src/animation.js`)

```js
export function animateVerdict(cardEl) { … }
```

Checks `window.matchMedia('(prefers-reduced-motion: reduce)').matches`. If true, sets the card to its final visible state immediately (Requirement 4.2). If false, adds the `verdict-reveal` CSS class which triggers the mask-coming-off keyframe animation (Requirement 4.1). No third-party animation library (Requirement 4.3).

---

## Domain Age Check (`src/domain-age.js`)

### Purpose

Scam websites are typically rented for a few days or weeks, used to steal money or codes, then abandoned. Looking up when a website name was first registered is a fast, objective signal of risk. The Domain_Age_Check feature surfaces this signal without ever sending the message text anywhere.

### Privacy contract

The module separates extraction (pure, no network) from lookup (network, on demand):

1. `extractDomains(text)` — pure function, finds website names in the pasted message, returns them. No network call.
2. `lookupDomain(domain)` — sends **only** the registrable domain name (e.g. `"ecocash-bonus.xyz"`) to `rdap.org`. Called only after the user presses "Check website age". The original message text is never passed to this function and never sent anywhere.

### Exported functions

#### `registrableDomain(hostname) → string`

Cuts a full hostname down to the registrable part a person would actually look up. Handles two-part second-level domains common in Africa and the UK (e.g. `co.zw`, `co.za`, `co.uk`).

```
"login.ecocash-bonus.xyz"  →  "ecocash-bonus.xyz"
"pay.ecocash.co.zw"        →  "ecocash.co.zw"
```

#### `extractDomains(text) → { domains: string[], shorteners: string[] }`

Pure function. Finds all URLs and bare domain-like tokens in `text`. Returns:
- `domains` — up to `MAX_DOMAINS` (3) registrable domain names, deduplicated, skipping known link shorteners and file extensions (`.pdf`, `.apk`, etc.) and email addresses.
- `shorteners` — any link-shortener hosts found (bit.ly, tinyurl.com, etc.). These are reported separately; their age is not looked up because a shortener's age tells nothing about the destination.

#### `parseRdap(rdapJson) → { created, expires, registrar }`

Pure function. Extracts three fields from a raw RDAP JSON response:
- `created` — `Date` from the `"registration"` event, or `null`
- `expires` — `Date` from the `"expiration"` event, or `null`
- `registrar` — string from the registrar entity's `fn` vCard field, or `null`

#### `ageLevel(created, now?) → { level, days }`

Pure function. Classifies age:

| `level` | Condition | UI colour |
|---------|-----------|-----------|
| `very-new` | under 30 days old | red |
| `new` | 30–179 days old | yellow |
| `older` | 180+ days old | neutral |
| `unknown` | `created` is null | red |

#### `describeAge(days) → string`

Pure function. Returns a human-readable age: `"today"`, `"4 days ago"`, `"3 months ago"`, `"2 years ago"`.

#### `explainDomain(domain, info, now?) → { level, headline, why, action, details }`

Pure function. Builds the plain-words result for one domain. Layout order matches what a non-technical person needs to see first:

1. **headline** — danger or warning statement with the age in plain words
2. **why** — everyday analogy explaining why a new website is a danger sign
3. **action** — a single instruction (do not open; do not enter PIN)
4. **details** — technical facts hidden by default: website name, made-on date, rented-until date, registered-through company, source attribution

Never uses the word "safe". The best result for an older website is a neutral statement that it has been around a while, plus a reminder that scammers can still copy or hack old websites.

#### `lookupDomain(domain, opts?) → Promise<{ ok, info? } | { ok, reason }>`

Async. Calls `https://rdap.org/domain/{domain}`. Sets an `AbortController` timeout (default 8 seconds). Returns:
- `{ ok: true, info }` — RDAP parsed successfully
- `{ ok: false, reason: 'not-found' }` — HTTP 404 (domain has no record)
- `{ ok: false, reason: 'unavailable' }` — network error, timeout, or non-404 HTTP error

The `fetchFn` option lets tests inject a mock instead of the real `fetch`, keeping network calls out of the test suite.

#### `buildExplanation(explained) → DocumentFragment`

DOM builder (not pure — creates DOM nodes). Renders one domain's result in order: headline paragraph, why paragraph, action paragraph, then a `<details>` / `<summary>` element labelled "Show details" containing the technical facts list. The `<details>` toggles the summary label between "Show details" and "Hide details".

#### `buildDomainAgeBox(text, opts?) → HTMLElement | null`

DOM builder and async coordinator. Called by the renderer after the verdict card is inserted. Returns `null` if the message contains no website names.

When website names are present, builds a `<section class="domain-age-box">` containing:

1. A "How old is this website?" heading
2. A shortener warning note (if any shortener links were found)
3. A privacy note naming the domains that will be checked and stating the message is not sent
4. A "Check website age" button
5. An `aria-live="polite"` results container

On button click:
- Disables the button and changes its label to "Checking…"
- Loops through each domain, calls `lookupDomain`, maps the response to an `explainDomain` result (or a fixed "no record" / "unavailable" explanation), applies a CSS modifier class (`domain-age-item--very-new`, `--new`, `--older`, `--unknown`) for colour coding, and appends the `buildExplanation` fragment
- Sets button label to "Checked" when done

### Age classification and result colours

| Condition | `level` | CSS class | Headline prefix |
|-----------|---------|-----------|-----------------|
| Under 30 days old | `very-new` | `domain-age-item--very-new` | 🚨 Danger |
| 30–179 days old | `new` | `domain-age-item--new` | ⚠️ Be careful |
| 180+ days old | `older` | `domain-age-item--older` | (neutral, no emoji) |
| No public record (HTTP 404) | `very-new` (overridden) | `domain-age-item--very-new` | 🚨 Danger |
| Lookup failed / unavailable | `unknown` | `domain-age-item--unknown` | ⚠️ Be careful |

### Result card layout (one domain)

```
┌─────────────────────────────────────────────┐
│  🚨 Danger: this website is 4 days old.      │  ← headline (plain words, danger first)
│                                             │
│  Think of it like a stall that opened      │  ← why (everyday analogy)
│  yesterday but says it is your bank…       │
│                                             │
│  What to do: do not open this link.        │  ← action
│  Do not enter your PIN or any code.        │
│                                             │
│  ▶ Show details                             │  ← collapsed by default
│    • Website name: ecocash-bonus.xyz        │
│    • Made on: 14 Jan 2025                   │
│    • Rented until: 14 Jan 2026              │
│    • Registered through: Namecheap Inc.     │
│    • Source: the public website record …   │
└─────────────────────────────────────────────┘
```

### Error handling

| Scenario | Handling |
|----------|----------|
| `extractDomains` called with null/undefined | Treated as empty string; returns `{ domains: [], shorteners: [] }` |
| `new URL()` throws on a malformed string | Caught silently by the hostname extractor; that token is skipped |
| File extension tokens (`.pdf`, `.apk`, etc.) | Filtered out in `extractDomains` before they reach `registrableDomain` |
| Email addresses (`user@domain.com`) | Filtered out by checking the character before the match |
| `lookupDomain` times out | `AbortController` fires after 8 s; caught, returns `{ ok: false, reason: 'unavailable' }` |
| `lookupDomain` gets HTTP 404 | Returns `{ ok: false, reason: 'not-found' }`; UI shows the "no public record" danger message |
| `parseRdap` receives malformed JSON | Pure function; guards every access with `Array.isArray` and optional chaining; returns nulls rather than throwing |

---

## Data Models

### EngineResult

```ts
interface EngineResult {
  verdict: "Unmasked" | "Suspicious" | "No_Known_Tricks";
  findings: Finding[];
}
```

### Finding

```ts
interface Finding {
  trickName: string;
  explanation: string;
  spans: Span[];
}
```

### Span

```ts
interface Span {
  start: number;   // inclusive character offset in original input
  end: number;     // exclusive character offset in original input
  text: string;    // the matched substring (redundant but convenient)
}
```

### Rule

```ts
interface Rule {
  id: string;
  severity: "definite" | "suspicious";
  explanation: string;
  match: (text: string) => Span[];
}
```

### ChecklistItem (compile-time constant, not persisted)

```ts
interface ChecklistItem {
  id: string;        // e.g. "two-step-verification"
  label: string;     // display text
  instruction: string; // ≤2 sentences
}
```

### localStorage Schema

Keys follow the pattern `unmask_checklist_{id}` (e.g. `unmask_checklist_two-step-verification`). Values are the string `"1"` (ticked) or absent/`"0"` (unticked). No other keys are written.

### DomainAgeInfo

```ts
interface DomainAgeInfo {
  created:   Date | null;   // date the domain was first registered
  expires:   Date | null;   // date the registration expires
  registrar: string | null; // company that registered it (from RDAP)
}
```

### DomainAgeResult

```ts
interface DomainAgeResult {
  level:    'very-new' | 'new' | 'older' | 'unknown';
  headline: string;   // danger/warning statement shown first
  why:      string;   // plain-words reason shown second
  action:   string;   // what the user should do, shown third
  details:  string[]; // technical facts hidden under "Show details"
}
```

### AgeClassification

```ts
interface AgeClassification {
  level: 'very-new' | 'new' | 'older' | 'unknown';
  days:  number | null;   // null when created date is unavailable
}
```

---

## Verdict Logic

```
findings = all rules that produced at least one span

if findings is empty:
  verdict = "No_Known_Tricks"
else if any finding has severity "definite":
  verdict = "Unmasked"
else:
  verdict = "Suspicious"
```

All six current trick types (`Code_Thief`, `PIN_Grabber`, `Fake_Prize`, `Fake_Loan`, `Friend_in_Trouble`, `Fake_EcoCash_Link`) are `severity: "definite"` per Requirement 3.1. The `"suspicious"` severity level is reserved for future rules (e.g. soft heuristics) without requiring a schema change.

**Displayed verdict strings** (Requirement 3.1–3.3):

| Level | Display text |
|-------|-------------|
| `Unmasked` | "Unmasked: this is a scam" |
| `Suspicious` | "Suspicious: be careful" |
| `No_Known_Tricks` | "No known tricks found" |

---

## Visual Design

### Theme

The masquerade-dark theme is defined entirely in CSS custom properties:

```css
:root {
  --color-bg:          #0d0a12;   /* deep near-black purple */
  --color-surface:     #1a1424;   /* card background */
  --color-accent:      #c8973a;   /* candlelight gold */
  --color-accent-glow: #c8973a44; /* glow tint */
  --color-danger:      #e05252;   /* Unmasked verdict */
  --color-warning:     #d4a017;   /* Suspicious verdict */
  --color-safe-alt:    #4a9e7f;   /* No_Known_Tricks (never called "safe") */
  --color-text:        #f0eaf8;   /* primary text, >7:1 on --color-bg */
  --color-text-muted:  #a899c0;   /* secondary text, >4.5:1 on --color-bg */
  --color-highlight:   #c8973a33; /* span highlight background */
}
```

WCAG AA compliance (Requirement 7.2):
- `--color-text` (#f0eaf8) on `--color-bg` (#0d0a12): contrast ~14:1 ✓
- `--color-accent` (#c8973a) on `--color-bg` (#0d0a12): contrast ~5.2:1 ✓
- `--color-danger` (#e05252) on `--color-surface` (#1a1424): contrast ~5.8:1 ✓

### Layout

Mobile-first single-column layout. Max-width `600px`, centred on wider screens. All sizing uses `rem`/`%`; no fixed pixel widths that break at 360px (Requirement 7.3).

```
┌─────────────────────────────┐  ← 360px min viewport
│  🎭  UNMASK  [tagline]       │  header
├─────────────────────────────┤
│  [textarea: paste here…]    │  scanner input
│  [Try an example]           │
│  [      Unmask      ]       │  primary CTA
├─────────────────────────────┤
│  ┌── verdict card ─────┐    │  result (hidden until scan)
│  │  UNMASKED: THIS IS… │    │
│  │  ─ Code_Thief        │    │
│  │    "send your OTP…" │    │
│  │  What to do next:   │    │
│  └─────────────────────┘    │
├─────────────────────────────┤
│  Lock your WhatsApp         │  checklist
│  ☐ Two-step verification    │
│  ☐ Add a passkey            │
│  …                          │
└─────────────────────────────┘
```

### Mask-Coming-Off Animation

```css
@keyframes mask-reveal {
  0%   { clip-path: inset(0 0 100% 0); opacity: 0; }
  60%  { clip-path: inset(0 0 0% 0);   opacity: 1; }
  100% { clip-path: inset(0 0 0% 0);   opacity: 1; transform: scale(1); }
}

.verdict-reveal {
  animation: mask-reveal 0.6s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

@media (prefers-reduced-motion: reduce) {
  .verdict-reveal { animation: none; opacity: 1; }
}
```

The `verdict-reveal` class is added by `animation.js` after the result card is inserted into the DOM.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Trick-matched input produces a Finding

*For any* non-empty input string that contains a phrase matching a trick rule, the Detection_Engine SHALL return a Finding whose `trickName` matches that rule and whose `spans` contain the matched text.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7**

---

### Property 2: Non-matching input produces no Finding for that rule

*For any* input string that contains no phrase matching a specific trick rule, the Detection_Engine SHALL return zero Findings for that rule.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.8**

---

### Property 3: EcoCash legitimate URL is not flagged

*For any* URL whose hostname exactly matches an EcoCash_Domain (`ecocash.co.zw` or `ecocashholdings.co.zw`) and which contains the string "ecocash", the Detection_Engine SHALL NOT return a Fake_EcoCash_Link Finding for that URL.

**Validates: Requirements 2.8**

---

### Property 4: EcoCash lookalike URL is flagged

*For any* URL that contains the string "ecocash" and whose hostname does NOT exactly match an EcoCash_Domain, the Detection_Engine SHALL return a Fake_EcoCash_Link Finding and include that URL in the spans.

**Validates: Requirements 2.7**

---

### Property 5: Verdict correctly reflects Finding severity

*For any* input string, if the Detection_Engine returns one or more Findings and at least one has `severity: "definite"`, the verdict SHALL be `"Unmasked"`. If all Findings have `severity: "suspicious"`, the verdict SHALL be `"Suspicious"`. If there are no Findings, the verdict SHALL be `"No_Known_Tricks"`.

**Validates: Requirements 3.1, 3.2, 3.3**

---

### Property 6: Rendered output never contains the word "safe"

*For any* EngineResult, the string produced by `renderResult` SHALL NOT contain the word "safe" (case-insensitive).

**Validates: Requirements 3.4**

---

### Property 7: Span offsets correctly identify the matched substring

*For any* Finding returned by the Detection_Engine, every Span in `finding.spans` SHALL satisfy: `inputText.slice(span.start, span.end) === span.text`.

**Validates: Requirements 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.6**

---

### Property 8: localStorage round-trip preserves checklist state

*For any* checklist item ID and boolean tick value, calling `storage.set(id, value)` followed by `storage.get(id)` SHALL return the same boolean value (when localStorage is available).

**Validates: Requirements 5.4, 5.5**

---

### Property 9: Checklist storage failure does not throw

*For any* call to `storage.set` or `storage.get` when localStorage is unavailable or throws, the function SHALL return without throwing an exception.

**Validates: Requirements 5.6**

---

### Property 10: Sample cycling visits every sample before repeating

*For any* sample set of size N, calling `nextSample()` N times SHALL return N distinct messages (each sample exactly once) before any repetition occurs.

**Validates: Requirements 6.3, 6.4**

---

### Property 11: extractDomains never sends data, is pure

*For any* input string, calling `extractDomains(text)` SHALL return a plain object with no network calls, no DOM access, and no side effects, and all returned items SHALL be strings.

**Validates: Requirement 9.1, 9.5**

---

### Property 12: ageLevel thresholds are consistent

*For any* `created` date, `ageLevel` SHALL return `"very-new"` when days < 30, `"new"` when 30 ≤ days < 180, `"older"` when days ≥ 180, and `"unknown"` when `created` is null. The returned `days` value SHALL equal `Math.floor((now - created) / DAY)` when `created` is not null.

**Validates: Requirements 9.7, 9.8**

---

### Property 13: explainDomain result never contains the word "safe"

*For any* domain name and `DomainAgeInfo`, the `headline`, `why`, `action`, and every `details` entry returned by `explainDomain` SHALL NOT contain the word "safe" (case-insensitive).

**Validates: Requirement 9.13**

---

### Property 14: lookupDomain only sends the domain name

`lookupDomain` SHALL call `fetchFn` with a URL of the form `https://rdap.org/domain/{domain}` where `{domain}` is `encodeURIComponent(domain)`. The URL SHALL NOT contain any part of the original message text.

**Validates: Requirements 9.3, 9.5**

---

## Error Handling

| Scenario | Handling |
|----------|----------|
| User taps "Unmask" with empty input | Inline validation error displayed; engine not called |
| `new URL()` throws on a malformed URL | Caught silently; that URL is skipped for Fake_EcoCash_Link evaluation |
| `localStorage` throws on read or write | `storage.js` catches; checklist displays without persistence |
| Regex engine throws on pathological input | Each `match()` function wraps its regex call in try/catch; returns `[]` on error |
| `animateVerdict` called before card is in DOM | Guard check; no-op if `cardEl` is null |
| `lookupDomain` times out | `AbortController` fires after 8 s; caught, returns `{ ok: false, reason: 'unavailable' }`; UI shows unavailable message |
| `lookupDomain` gets HTTP 404 | Returns `{ ok: false, reason: 'not-found' }`; UI shows the "no public record" danger result |
| `extractDomains` matches a file extension or email address | Filtered out before returning; never passed to `lookupDomain` |

---

## Testing Strategy

### Framework

**Vitest** — zero-config with Vite, runs in Node (no browser required), supports ES modules natively.

```json
// vite.config.js (test section)
{
  "test": {
    "environment": "node",
    "coverage": { "provider": "v8", "include": ["src/engine.js", "src/rules.js", "src/storage.js", "src/samples.js"] }
  }
}
```

### Test File Layout

```
tests/
  engine.test.js       — Detection_Engine unit tests (all trick types)
  rules.test.js        — Rule schema validation (every rule has required fields)
  storage.test.js      — localStorage wrapper (happy path + failure)
  samples.test.js      — Sample cycling and distinctness
  renderer.test.js     — DOM output tests (jsdom environment)
  domain-age.test.js   — extractDomains, parseRdap, ageLevel, describeAge, explainDomain unit tests; lookupDomain with mocked fetch
  engine.property.js   — Property-based tests (fast-check)
```

### Unit Tests (example-based)

Each trick type requires at minimum:
- One **positive** test: input containing a triggering phrase → Finding returned with correct `trickName`
- One **negative** test: input that resembles but does not trigger the rule → no Finding

Additional cases per trick:
- Case-insensitive match (e.g. "OTP" vs "otp")
- Multi-match (input contains two triggering phrases → two spans)
- `Fake_EcoCash_Link`: legitimate domain → no finding; lookalike domain → finding

### Property-Based Tests (fast-check)

Vitest + [fast-check](https://fast-check.io/) for property tests. Minimum 100 runs per property (fast-check default is 100).

Each property test references its design document property with a comment:
```js
// Feature: unmask, Property 1: Trick-matched input produces a Finding
```

**Properties to implement as automated tests:**

| Design Property | Test approach |
|-----------------|---------------|
| Property 1 | Generate arbitrary padding strings around known trigger phrases; verify Finding present |
| Property 2 | Generate arbitrary strings not containing any rule's trigger vocabulary; verify no Findings |
| Property 3 | Generate `https://ecocash.co.zw/...` and `https://ecocashholdings.co.zw/...` URLs with arbitrary paths; verify no Fake_EcoCash_Link |
| Property 4 | Generate URLs containing "ecocash" with arbitrary non-EcoCash hostnames; verify Fake_EcoCash_Link Finding |
| Property 5 | Generate combinations of definite/suspicious/no Findings; verify verdict derivation |
| Property 6 | Generate arbitrary inputs; call `renderResult`; assert output contains no "safe" (using jsdom) |
| Property 7 | Generate inputs that trigger any rule; for every span verify `input.slice(start, end) === text` |
| Property 8 | Generate arbitrary key/value pairs; call set then get; verify round-trip in mocked localStorage |
| Property 9 | Mock localStorage to throw; call set and get; assert no exception |
| Property 10 | Call `nextSample()` N times (N = sample array length); verify all results are distinct |

### What is NOT property-tested

- **CSS rendering and animation** (Requirement 4.1–4.3): verified by visual inspection and a single snapshot test
- **WCAG contrast ratios** (Requirement 7.2): verified by running axe-core against the built HTML in CI
- **Checklist DOM rendering** (Requirement 5.1–5.3): example-based tests with jsdom
- **Bundle size** (Requirement 7.7): a single CI check on `dist/` size after `vite build`
