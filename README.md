# Unmask

A mobile-first scam detector for Zimbabwe. Paste a suspicious message or link, tap **Unmask**, and the app tells you every trick the scammer is using — in plain English.

Built for the **Kiroween 2026 hackathon**.

---

## The problem

EcoCash and WhatsApp scams are common in Zimbabwe. Scammers send messages that look official and try to trick people into sharing their mobile money PIN or a one-time code. Once they have that, the money is gone. Most people cannot tell a fake message from a real one.

Unmask helps ordinary phone users spot these tricks before they act on them.

---

## How it works

1. You paste a suspicious message or link into the text area.
2. The app checks it against a set of named trick patterns — things like PIN requests, fake EcoCash links, fake prizes, and urgent "friend in trouble" appeals.
3. It shows you a verdict (**Unmasked**, **Suspicious**, or **No known tricks found**), highlights the exact words that triggered each rule, and tells you what to do next.

All detection runs in your browser. The app never reads, stores, or sends your text anywhere.

---

## Running the app

```bash
npm install
npm run dev
```

Then open the URL shown in your terminal (usually `http://localhost:5173`).

**Run the tests:**

```bash
npm test
```

---

## Privacy promise

- Everything runs in the browser. No server, no backend, no accounts.
- The text you paste is never stored (not even in `localStorage`), never logged, and never sent anywhere.
- The only thing saved in `localStorage` is which WhatsApp security checklist items you have ticked.
- There are no analytics scripts, tracking pixels, or external requests of any kind.

---

## How Kiro was used

This project was built entirely with Kiro.

- **Specs** (`/.kiro/specs/unmask/`) — Kiro helped write the requirements document, design document, and task list before a single line of code was written. The spec covers every detection rule, the verdict display, the WhatsApp checklist, and accessibility requirements.
- **Steering** (`/.kiro/steering/safety.md`) — A steering file keeps Kiro's behaviour aligned with the app's safety principles throughout the whole project: never ask for a PIN, never store pasted text, never call an external API, never claim a message is "safe".
- **Tasks** (`/.kiro/specs/unmask/tasks.md`) — Kiro tracked each implementation task and worked through them in order, running tests to verify each one before moving on.

---

## Images and animation

The clown/masquerade concept images were generated with **Google Nano Banana**. The mask-reveal animation on the verdict card was written in code with Kiro.

---

## Disclaimer

Unmask can only detect the tricks it knows about. A result of "No known tricks found" does not mean a message is safe. **Never share your PIN or codes with anyone.**
