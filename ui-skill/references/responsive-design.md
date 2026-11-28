# Responsive checks

Use the active Fidelosh stylesheet and actual content widths to choose when a layout changes. For a representative review, inspect a narrow phone around 375–390 px, a tablet around 768 px when relevant, and a wide desktop around 1280–1440 px. These are QA samples.

- Test the public header with a long label and the form with its demo controls when enabled.
- Keep the sign-in form and scanner confirmation usable in portrait. Let button groups and labels wrap.
- On data screens, constrain scroll to the tab strip or table that needs it. Confirm the viewport itself fits without horizontal clipping.
- If a page supports RTL, test logical alignment, overflow, direction-sensitive icons and text truncation in that mode.
- Capture asynchronous surfaces after content becomes visible. For transitions, wait for the actual rendered state or use reduced motion.
