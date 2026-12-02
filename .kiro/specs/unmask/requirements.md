# Requirements Document

## Introduction

Unmask is a mobile-first static web application that helps ordinary phone users in Zimbabwe recognise common scams before they act on them. Users paste a suspicious message or link and tap a button; the app applies rule-based detection entirely in the browser and returns a verdict that names every trick found, highlights the exact triggering words, and tells the user what to do next. No text is ever stored or transmitted. The app also provides a WhatsApp security checklist and sample scam messages so that first-time visitors can explore it immediately.

## Glossary

- **App**: The Unmask static web application running in the user's browser.
- **Scanner**: The browser-side component that accepts pasted text and returns a verdict.
- **Detection_Engine**: The JavaScript module that evaluates pasted text against the rule set and produces findings.
- **Rule_File**: The single data file (`src/rules.js`) that defines all trick-detection rules, fully separate from application logic.
- **Trick**: A named scam pattern detected by the Detection_Engine. Valid trick names are: Code_Thief, PIN_Grabber, Fake_Prize, Fake_Loan, Friend_in_Trouble, Fake_EcoCash_Link.
- **Finding**: A single instance of a Trick identified within the input, carrying the matched text span(s) and a one-sentence plain-language explanation.
- **Verdict**: The overall result returned by the Detection_Engine after evaluating the full input. Valid verdict levels are: **Unmasked** (definite scam), **Suspicious** (possible scam), **No_Known_Tricks** (no rules fired).
- **Checklist**: The "Lock your WhatsApp" feature listing security steps a user can tick off.
- **Sample_Messages**: Pre-written fictional scam messages used for demonstration.
- **Reduced_Motion**: The user's operating system preference `prefers-reduced-motion: reduce`.
- **WCAG_AA**: Web Content Accessibility Guidelines 2.1 Level AA contrast ratio requirements (minimum 4.5:1 for normal text, 3:1 for large text).
- **EcoCash_Domain**: Either `ecocash.co.zw` or `ecocashholdings.co.zw`.
- **localStorage**: The browser's `localStorage` Web Storage API, used only for checklist tick state.
- **Domain_Age_Check**: The feature in `src/domain-age.js` that extracts website names from a message and looks up their public RDAP record on demand.
- **RDAP**: Registration Data Access Protocol — the modern public record for website name registrations, successor to WHOIS.
- **Registrable_Domain**: The shortest part of a hostname that a person actually registers, e.g. "ecocash-bonus.xyz" from "login.ecocash-bonus.xyz".
- **Age_Level**: The danger classification of a website's age: `very-new` (under 30 days, red), `new` (30–180 days, yellow), `older` (180+ days, neutral), or `unknown` / `not-found` (red).

---

## Requirements

### Requirement 1: Message Scanner Input

**User Story:** As a Zimbabwe phone user, I want to paste a suspicious message or link into the app, so that I can find out whether it is a scam before I act on it.

#### Acceptance Criteria

1. THE App SHALL display a single text input area on the main screen where the user can paste or type a message or URL.
2. THE App SHALL display a clearly labelled button with the text "Unmask" that the user taps to start analysis.
3. WHEN the user taps "Unmask" with an empty input, THE Scanner SHALL display an inline error message prompting the user to enter a message.
4. WHEN the user taps "Unmask" with non-empty input, THE Scanner SHALL pass the full input text to the Detection_Engine without modifying, storing, or transmitting it.
5. THE App SHALL NEVER send pasted text to any external server, analytics service, or API.
6. THE App SHALL NEVER ask the user for a PIN, password, verification code, or any personal credential.

---

### Requirement 2: Detection Engine Rules

**User Story:** As a Zimbabwe phone user, I want the app to identify every scam trick present in a message, so that I know exactly what the scammers are trying to do.

#### Acceptance Criteria

1. THE Detection_Engine SHALL evaluate input text against every rule defined in the Rule_File and return a list of zero or more Findings.
2. WHEN input text matches the Code_Thief rule, THE Detection_Engine SHALL return a Finding with trick name "Code_Thief" and the exact matched text span(s).
   - Code_Thief targets requests for OTP, verification code, one-time PIN, or registration code.
3. WHEN input text matches the PIN_Grabber rule, THE Detection_Engine SHALL return a Finding with trick name "PIN_Grabber" and the exact matched text span(s).
   - PIN_Grabber targets requests for a mobile money PIN or account PIN.
4. WHEN input text matches the Fake_Prize rule, THE Detection_Engine SHALL return a Finding with trick name "Fake_Prize" and the exact matched text span(s).
   - Fake_Prize targets unsolicited prize, lottery, or giveaway claims ("you have won", "congratulations, you are selected", "claim your reward", and similar phrases).
5. WHEN input text matches the Fake_Loan rule, THE Detection_Engine SHALL return a Finding with trick name "Fake_Loan" and the exact matched text span(s).
   - Fake_Loan targets offers of instant or emergency loans requiring upfront fees or personal codes.
6. WHEN input text matches the Friend_in_Trouble rule, THE Detection_Engine SHALL return a Finding with trick name "Friend_in_Trouble" and the exact matched text span(s).
   - Friend_in_Trouble targets urgent appeals posing as a known contact in distress who needs money or codes.
7. WHEN a URL in the input text contains the string "ecocash" and the URL's hostname does not match an EcoCash_Domain, THE Detection_Engine SHALL return a Finding with trick name "Fake_EcoCash_Link" and the matched URL.
8. WHEN a URL in the input text contains the string "ecocash" and the URL's hostname exactly matches an EcoCash_Domain, THE Detection_Engine SHALL NOT return a Fake_EcoCash_Link Finding for that URL.
9. THE Detection_Engine SHALL be callable from unit tests independently of any DOM or UI code.
10. THE Rule_File SHALL be the sole location where trick patterns are defined; no pattern literals SHALL appear in application UI code.

---

### Requirement 3: Verdict and Result Display

**User Story:** As a Zimbabwe phone user, I want to see a clear verdict and explanation of every trick found, so that I understand the risk and know what to do next.

#### Acceptance Criteria

1. WHEN the Detection_Engine returns one or more Findings that include at least one trick rated as definite (Code_Thief, PIN_Grabber, Fake_EcoCash_Link, Fake_Prize, Fake_Loan, Friend_in_Trouble), THE Scanner SHALL display the verdict "Unmasked: this is a scam".
2. WHEN the Detection_Engine returns one or more Findings that are all rated as suspicious-level only, THE Scanner SHALL display the verdict "Suspicious: be careful".
3. WHEN the Detection_Engine returns zero Findings, THE Scanner SHALL display the verdict "No known tricks found".
4. THE App SHALL NEVER display the word "safe" or any phrase that implies a message has been verified as harmless.
5. WHEN the verdict is "No known tricks found", THE Scanner SHALL display a reminder that the user should never share a PIN or code with anyone.
6. THE Scanner SHALL list every Finding returned by the Detection_Engine, each with: the Trick name, a one-sentence plain-language explanation, and the exact words from the input that triggered the Finding highlighted visually.
7. THE Scanner SHALL display a "what to do next" section containing at least three actionable steps appropriate to the verdict level.
8. WHEN the verdict is "Unmasked: this is a scam" or "Suspicious: be careful", the "what to do next" section SHALL include the advice to report the message and to not reply or click any links.

---

### Requirement 4: Verdict Animation

**User Story:** As a user, I want a satisfying visual response when a verdict is revealed, so that the result feels clear and memorable.

#### Acceptance Criteria

1. WHEN a verdict is displayed, THE App SHALL play a "mask coming off" reveal animation on the verdict card.
2. WHEN the user's device has Reduced_Motion enabled, THE App SHALL skip the animation and display the verdict card immediately without motion.
3. THE App SHALL apply the animation via CSS; no third-party animation library SHALL be required.

---

### Requirement 5: WhatsApp Security Checklist

**User Story:** As a Zimbabwe phone user, I want a step-by-step guide to locking my WhatsApp, so that scammers cannot take over my account.

#### Acceptance Criteria

1. THE App SHALL provide a "Lock your WhatsApp" checklist section containing exactly the following items in order:
   - Turn on two-step verification
   - Add a passkey
   - Add a recovery email
   - Check linked devices
   - Never share registration codes
2. THE App SHALL display a brief how-to instruction (two sentences or fewer) for each checklist item.
3. THE App SHALL display a tick box (checkbox) beside each checklist item.
4. WHEN the user ticks a checklist item, THE App SHALL save that item's ticked state to localStorage so that the state persists across page reloads.
5. WHEN the page loads, THE App SHALL restore each checklist item's ticked state from localStorage.
6. WHEN localStorage is unavailable, THE App SHALL display the checklist without persistence and SHALL NOT throw an error.

---

### Requirement 6: Sample Scam Messages

**User Story:** As a first-time visitor or a judge evaluating the app, I want to load a sample scam message with one tap, so that I can see how the detection works without composing my own message.

#### Acceptance Criteria

1. THE App SHALL display a "Try an example" button that is visible before the user has pasted any message.
2. THE App SHALL contain at least five distinct Sample_Messages, each representing a different Trick type.
3. WHEN the user taps "Try an example", THE App SHALL load one of the Sample_Messages into the text input area.
4. WHEN the user taps "Try an example" multiple times, THE App SHALL cycle through or randomly select from the full set of Sample_Messages so the user can experience different trick types.
5. ALL Sample_Messages SHALL be entirely fictional; they SHALL NOT reproduce real company names as endorsements, real phone numbers, or real personal names.

---

### Requirement 7: Visual Design and Accessibility

**User Story:** As a Zimbabwe phone user browsing on a low-end Android, I want the app to look polished and be easy to read, so that I trust the information and can use it comfortably.

#### Acceptance Criteria

1. THE App SHALL use a dark background with a masquerade-themed visual design (deep colours, mask motifs, candlelight glow accents).
2. THE App SHALL meet WCAG_AA contrast requirements for all text and interactive elements.
3. THE App SHALL display correctly on a viewport width of 360px without horizontal scrolling.
4. THE App SHALL use a mobile-first CSS layout; all core functionality SHALL be accessible without a mouse.
5. THE App SHALL provide visible text labels for every interactive element; icon-only controls SHALL NOT be used.
6. THE App SHALL NOT use any real company logos or registered trademarks as graphical assets.
7. THE App SHALL load its initial view within 3 seconds on a 3G mobile data connection (approximately 1 Mbps download).
8. THE App SHALL NOT load any resource from an external CDN or third-party server; all assets SHALL be bundled or inlined at build time.

---

### Requirement 9: Website Age Check

**User Story:** As a Zimbabwe phone user, I want to know how old a website in a suspicious message is, so that I can tell whether it was made recently — the way scam sites usually are.

#### Acceptance Criteria

1. WHEN the pasted message contains one or more website names, THE App SHALL display a "How old is this website?" section below the verdict card.
2. THE "How old is this website?" section SHALL contain a clearly labelled "Check website age" button.
3. WHEN the user presses "Check website age", THE App SHALL look up the public registration record (RDAP/WHOIS) for each website name found in the message.
4. THE App SHALL NEVER look up a website name before the user presses "Check website age".
5. THE App SHALL NEVER send the message text to any external server. Only the website name (e.g. "ecocash-bonus.xyz") is sent, and only to rdap.org.
6. THE App SHALL look up at most three website names per message.
7. WHEN a website is under 30 days old, THE App SHALL display a red danger result for that website.
8. WHEN a website is between 30 and 180 days old, THE App SHALL display a yellow warning result for that website.
9. WHEN no public record is found for a website, THE App SHALL display a red danger result for that website.
10. WHEN a website age result is displayed, THE App SHALL show: a danger or warning headline first, then a plain-words explanation of why age matters, then a "what to do" instruction.
11. THE technical facts (date made, rented until, registered through) SHALL be hidden by default under a "Show details" disclosure element, and SHALL NOT appear in the main result.
12. WHEN a message contains a short-link (such as bit.ly or tinyurl.com), THE App SHALL display a note warning that short links hide the real website, and SHALL NOT attempt to look up the short-link domain's age.
13. THE App SHALL NEVER tell the user a website is "safe". The best result for an older website is a neutral statement that it has been around for some time, followed by a reminder that scammers can copy or hack old websites.
14. THE lookup uses rdap.org, a free public service. THE App SHALL handle timeout and unavailable responses gracefully with a plain-words explanation, and SHALL NOT throw an unhandled error.

---

### Requirement 8: Technical Architecture

**User Story:** As a developer maintaining the app, I want a clean, testable codebase with detection rules in one place, so that adding new tricks or updating existing ones is fast and low-risk.

#### Acceptance Criteria

1. THE App SHALL be built with Vite using plain JavaScript, HTML, and CSS without any JavaScript framework dependency.
2. THE Detection_Engine SHALL be implemented as a pure function (or a set of pure functions) that accepts a string and returns a structured result, with no side effects.
3. THE Rule_File SHALL export an array of rule objects; each rule object SHALL define at minimum: a trick name, one or more match patterns, a plain-language explanation, and a severity level.
4. THE App SHALL include a unit test suite that covers every Trick type with at least one message that SHOULD trigger the rule and at least one message that SHOULD NOT trigger that rule.
5. THE App SHALL be deployable as a static site (HTML, CSS, JS only) to any free static hosting service with no server-side runtime required.
6. THE App SHALL NOT include any analytics, telemetry, tracking pixel, or third-party script.
7. THE App SHALL NOT require user accounts or authentication of any kind.
8. THE App SHALL store NO user data beyond checklist tick state in localStorage; localStorage SHALL be used exclusively for that purpose.
