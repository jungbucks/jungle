# Jungle security hardening

Approved scope: user requested fixes for the four findings from the local audit.
Keep the static BYOK app and existing files. No backend or calculation-policy changes.

1. Add failing security regression tests using isolated storage and the actual modules.
2. Validate all backup entries before writes, reject malformed state, roll back failed writes;
   use the same validators when loading persisted state. Preserve legacy valid formats.
3. Escape restored numeric display values as defense in depth. Neutralize spreadsheet
   formula prefixes and cell separators in both CSV and tab-separated clipboard output.
4. Keep Gemini keys in memory by default; explicit device-storage opt-in, deletion, and
   migration of legacy stored keys into memory with removal from persistent storage.
5. Add security tests to verify.mjs, render invariant with a deliberately broken fixture,
   bump the service-worker cache, update storage documentation, run the full gate and review.

Ruling: implement in the existing clean checkout; the user requested an in-place repair.
Ruling: existing device keys move to memory once; users may opt in to persistent storage again.
The prior local probes demonstrated raw HTML, malformed-state startup failure and CSV formula
preservation before implementation. Browser and deployment checks are separately reported.

Completed verification: 332 calculation cases, 25 workflow cases, 12 security cases,
search/copy/site-search suites, and 207 rendered screens across 11 invariants pass.
Independent review found exponent-number compatibility and automatic overwrite of rejected
storage; regression tests failed first, both issues were fixed, and the reviewer rechecked them.
Local Chromium verified actual key input/opt-in/revocation/deletion controls, invalid-backup
rejection, and absence of injected elements after rendering. No real API key or API request used.
