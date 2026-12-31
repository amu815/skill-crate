---
name: zero-slop-ui
description: Build or audit frontend interfaces and CSS components for coherent spacing and typography tokens, WCAG contrast ratios, keyboard focus states, and responsive layout without template clutter.
---

# Zero-Slop UI

## When to Use

Use when building, refactoring, or auditing frontend interfaces, component libraries, forms, dialogs, and CSS layouts. Skip for headless backend services or CLI tools with no visual DOM.

## Workflow

1. **Ground styles in design tokens**: Reuse existing CSS custom properties or theme tokens for type scale, `4px`/`8px` spacing rhythm, radii, borders, and semantic colors. On new UIs, define restrained tokens (`--bg`, `--surface`, `--text`, `--text-muted`, `--border`, `--accent`, `--danger`) rather than scattered hex literals and random pixel offsets.
2. **Sharpen hierarchy and strip template clutter**: Give each screen one primary focal action and a readable measure (`60-75ch`). Cut generic AI-template cliches: gratuitous purple-cyan gradients, blur orbs, nested card-in-card wrappers, emoji grids, and unrequested glassmorphism.
3. **Cover interactive and async states**: Implement `default`, `hover`, `active`, `focus-visible`, `disabled`, `loading`, `empty`, and `error` states on controls and views, reserving box size while loading to avoid layout shift (`CLS`).
4. **Enforce semantic HTML and keyboard flow**: Use native `<button>`, `<a>`, `<label for>`, `<dialog>`, and landmarks over `<div onClick>`. Verify `Tab` order, `Escape` dismissal with focus return, crisp `:focus-visible` rings, and WCAG AA contrast (`>= 4.5:1` text, `>= 3:1` large text and controls).
5. **Check responsive breakpoints and motion**: Test `320px`, `768px`, and `1280px+` widths for overflow, size touch targets `>= 44x44px` on mobile, and honor `@media (prefers-reduced-motion: reduce)`.

## Guardrails & Verification

- Never remove focus outlines (`outline: none`) without a high-contrast `:focus-visible` ring.
- Reject icon-only buttons lacking `aria-label` and invalid inputs lacking `aria-invalid` / `aria-describedby` links.
- Inspect computed DOM styles and multi-viewport renders when browser tools are available.

## Output Format

- **Tokens & Hierarchy**: Typography, spacing tokens, palette, and clutter removed.
- **Accessibility & States**: WCAG contrast, `focus-visible` keyboard flow, semantics, and async states.
- **Responsive Check**: Reflow across `320px`, `768px`, and desktop plus `prefers-reduced-motion`.
- **Updated Files**: Component and CSS paths modified.
