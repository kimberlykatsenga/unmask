/**
 * Samples Module
 * Holds fictional sample scam messages and implements cycling logic.
 * All messages are entirely made up and are labelled as examples only.
 * No real phone numbers, real personal names, or real company endorsements.
 */

const samples = [
  // Code_Thief — requests an OTP / verification code
  `[Example] ALERT: Your mobile account access is being updated. To complete verification, reply with the one-time PIN sent to your phone. Do NOT ignore this — your account will be suspended in 10 minutes if you do not confirm your OTP now. Reply STOP to cancel.`,

  // PIN_Grabber — requests a mobile money PIN
  `[Example] Dear valued customer, our system has detected unusual activity on your mobile money wallet. To protect your funds, please send your account PIN to our security team by replying to this message. Failure to confirm your mobile money PIN within 1 hour will result in your account being frozen.`,

  // Fake_Prize — lucky winner / prize claim
  `[Example] Congratulations! You are a lucky winner in the Zim National Consumer Reward Draw. You have won a cash prize of USD 500. To claim your prize, call 077-XXXXXXX or visit our agent. This offer expires in 24 hours. Claim your reward now before it is too late!`,

  // Fake_Loan — instant loan with upfront fee
  `[Example] Need cash urgently? QuickFunds is offering instant loans of up to $2 000 — no paperwork, no credit check. Apply in 5 minutes. A small processing fee of $5 is required upfront to unlock your emergency loan. Send the fee via mobile money and receive your loan within the hour. Borrow now!`,

  // Friend_in_Trouble — impersonating a contact in distress
  `[Example] Hey, it's me, I'm stranded at the bus rank and my phone is almost dead. I lost my wallet and I really need you to send me some money urgently. Can you send me $20 via mobile money? I'm in trouble and I will pay you back tomorrow I promise. Please help me with the money as soon as you can.`,

  // Fake_EcoCash_Link — lookalike URL containing "ecocash" on a fake domain
  `[Example] Your mobile wallet has been flagged for verification. Click the link below within 30 minutes to avoid suspension: https://ecocash-payments.info/verify?ref=ZW2024. This is an automated security notice. Do not share this link with anyone.`,
];

let cursor = -1;

/**
 * Return the next sample message, cycling through all samples before repeating.
 * @returns {string}
 */
export function nextSample() {
  cursor = (cursor + 1) % samples.length;
  return samples[cursor];
}

export { samples };
