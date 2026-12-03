# Safety rules for Unmask

- Never create an input field for a PIN, password or verification code.
- Never store, log, print or send the text the user pastes: not to localStorage, the console, analytics or any API.
- No backend, no accounts, no tracking scripts. The ONLY outside call allowed is the website age check (src/domain-age.js): it sends just the website name (never the message) to rdap.org, and only after the user presses "Check website age".
- Never tell the user a message is "safe". The best verdict is "No known tricks found", always followed by: never share your PIN or codes with anyone.
- No real company logos, and no copies of real app screens or PIN pop-ups. Sample scams are made up and labelled "Example".
- The real EcoCash website addresses are ecocash.co.zw and ecocashholdings.co.zw (and their www. versions). Any other address that uses the word "ecocash" is a fake.
- Link rules only read the address text. Never open, fetch or preview a link from a pasted message. Only the website age check may contact anyone, and only as described above.
- An address that uses another brand's name (WhatsApp, Facebook, Econet, NetOne, OneMoney, InnBucks, ZESA) but is not on that brand's real address is flagged. Short links and free website hosts are flagged as "Throwaway link". Say "do not open it", never "this link is safe".
- Explanations use plain, simple English (short sentences, no jargon) so non-technical users understand them.