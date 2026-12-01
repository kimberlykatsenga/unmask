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

## The 3D scene (Three.js)

On laptops and strong phones, the app runs a real-time 3D haunted scene behind the page, built with [Three.js](https://threejs.org):

- Three fully modelled spiders with jointed, hairy legs that move, glossy bodies with gold masquerade markings, and glowing red eyes that blink. They hang on their own silk threads.
- Silk corner webs with dew drops, a cratered moon, twinkling stars, drifting fog, flickering candles and floating embers.
- Bloom glow, vignette and film grain, with the camera gently following your mouse (or the tilt of your phone).
- **It reacts to the verdict.** For a scam, red lightning strikes, the spiders drop down beside the result with blazing eyes, then race back up when the clown runs away. *Suspicious* gives an amber glow, and *No known tricks found* gives calm moonlight.

**Built for Zimbabwe's phones and data costs.** The 3D code is a separate download, and it is only fetched on devices that can handle it. It is skipped when Data Saver is on, on 2G, on phones with under 4 GB of memory, and for people who prefer reduced motion. Those visitors get the lightweight version (about 15 KB of code). There's a **3D on/off** button in the header, and you can add `?3d=on` or `?3d=off` to the address. The scene pauses when the tab is hidden, and lowers its quality automatically if the device starts to struggle.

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
- **Screenshots are read on your own phone.** The "Upload screenshot" button uses [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache 2.0 licence) to read the words in the picture inside your browser. The picture is never uploaded. The reader files are served from this site (`/public/ocr/`) and are only downloaded the first time someone uses the button.
- The only things saved in `localStorage` are which WhatsApp security checklist items you have ticked, and whether you switched the 3D scene on or off.
- There are no analytics scripts, tracking pixels, or external requests of any kind.

---

## How Kiro was used

This project was built with Kiro.

- **Specs** (`/.kiro/specs/unmask/`) — Kiro helped write the requirements document, design document, and task list before a single line of code was written. The spec covers every detection rule, the verdict display, the WhatsApp checklist, and accessibility requirements.
- **Steering** (`/.kiro/steering/safety.md`) — A steering file keeps Kiro's behaviour aligned with the app's safety principles throughout the whole project: never ask for a PIN, never store pasted text, never call an external API, never claim a message is "safe".
- **Tasks** (`/.kiro/specs/unmask/tasks.md`) — Kiro tracked each implementation task and worked through them in order, running tests to verify each one before moving on.

---

- **Other help** — After the main build, I used Claude (Anthropic) to help add the "Loan_Bait" rule (tested on real fake-loan posts seen on TikTok in Zimbabwe) and the "Upload screenshot" reader.

---

## Images and animation

The clown/masquerade concept images were generated with **Google Nano Banana**. The mask-reveal animation on the verdict card was written in code with Kiro.

---

## Disclaimer

Unmask can only detect the tricks it knows about. A result of "No known tricks found" does not mean a message is safe. **Never share your PIN or codes with anyone.**
