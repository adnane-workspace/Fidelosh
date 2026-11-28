---
name: scanosh-design-system
description: Design or review Fidelosh interfaces using public Scanosh visual patterns and the existing Fidelosh components. Use for frontend styling, page layout, component changes and UI reviews.
---

# Scanosh design system for Fidelosh

Use Scanosh's navy and warm sand palette, typography and visual hierarchy as references for original Fidelosh screens. Keep Fidelosh branding, copy, product flows and data. Make changes only to the screens and components in the request.

1. Read the relevant reference below. Check the current view, shared components in `frontend/src/components.jsx` and live CSS tokens in `frontend/src/style.css` before editing. Reuse what is already implemented. The JSON palette documents the design reference and is independent of runtime CSS.
2. Choose the visual treatment by screen. Use navy and sand for product identity. Use emerald for Fidelosh loyalty and success. Apply a merchant's brand only to merchant-facing public content and the corresponding customer card. Keep account controls and back-office navigation in the platform palette.
3. Preserve existing journeys and permissions. Render readable loading, empty and error states where the changed view fetches data. Keep the functional label and keyboard behavior of changed controls.
4. Check the affected screen in the browser at representative narrow and wide sizes after content loads. Include the tablet transition when changing navigation or grids. Run the checks that cover the modified frontend.

- [Public Scanosh observations](references/scanosh-observations.md) records the inspected pages, computed values and what is in scope for adaptation.
- [Color and typography](references/design-tokens.md) and [token data](assets/design-tokens.json) cover values and intended use.
- [Layouts](references/layouts.md) covers landing, authentication, administration and wallet screens.
- [Components](references/components.md) covers actions, fields, cards and feedback.
- [Responsive design](references/responsive-design.md) and [accessibility](references/design-rules.md) cover verification.
