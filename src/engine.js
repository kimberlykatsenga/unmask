/**
 * Detection Engine
 * Pure function — no DOM, no side effects.
 */

import { rules } from "./rules.js";

/**
 * Evaluate inputText against all rules.
 * @param {string} inputText  Raw pasted string from the user.
 * @returns {{ verdict: "Unmasked"|"Suspicious"|"No_Known_Tricks", findings: Array }}
 */
export function evaluate(inputText) {
  const findings = [];

  for (const rule of rules) {
    const spans = rule.match(inputText);
    if (spans.length > 0) {
      findings.push({
        trickName: rule.id,
        explanation: rule.explanation,
        severity: rule.severity,
        spans,
      });
    }
  }

  let verdict;
  if (findings.length === 0) {
    verdict = "No_Known_Tricks";
  } else if (findings.some((f) => f.severity === "definite")) {
    verdict = "Unmasked";
  } else {
    verdict = "Suspicious";
  }

  return { verdict, findings };
}
