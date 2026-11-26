# KRONOS PRISM

**Intelligence beyond threats.** PRISM uses refracted light as a visual reference for explainability. The same observation can be examined through device context, model attribution and human review. Select the labels around the homepage prism to explore those three perspectives.

## Color and surfaces

| Role | Treatment | Examples |
| --- | --- | --- |
| Primary action | Violet, with a clearly legible text label | Explore Platform, selected workspace navigation |
| Navigation | Dark charcoal sidebar, rounded items, violet-to-blue active state | Eight main workspace modules |
| Public canvas | Pale lavender, white reading surfaces, quiet rules | Platform exhibits and documentation |
| Device context | Violet gradient | Connected Devices metric |
| Traffic | Mint and teal | Network Activity metric and traffic series |
| Detections | Peach and orange | Detected Threats metric |
| System state | Lime green | System Health metric |
| Severity | Named levels paired with color | Critical, High, Medium and Low labels on incidents |

Use `--bg`, `--panel`, `--ink`, `--muted`, `--line` and `--accent` for the main surface, text and interaction roles. The public exhibit styles inherit them through scoped `--kx-*` variables. Deep plum, mint and peach illustration plates retain their own foreground/background pairs. The site sets `data-theme` on the document element and remembers the selected theme through the session provider.

## Typography and layout

The project packages Manrope Variable and Space Grotesk Variable locally. Space Grotesk gives the hero its compact display lettering. Manrope carries navigation, explanations, forms and workspace content. Use monospace for technical identifiers and terminal output.

The landing page moves from the interactive prism into the detection, explanation and response exhibits. Each section introduces one question. A reader can select an architecture stage, model stage, feature contribution, agent or workspace view. The article pages retain their own reading column and resource navigation.

The console uses a dark navigation rail and a brighter content area. Hero artwork, chart labels and data tables resize independently. On narrow screens use the public menu or workspace drawer. Keep chart and table controls reachable without panning the entire page.

## Data visualization conventions

- **Activity bars** represent observations in a time window. Provide series labels, units and accessible values. A count of observations can differ from a count of incidents.
- **Severity distributions** group incident records by their actual level. The chart center describes its counted population.
- **TreeSHAP charts** use a zero baseline and signed contributions. Keep the output scale visible. A negative contribution reduces the selected output relative to its baseline.
- **Topology** displays only supplied links and their endpoints. Use pan, zoom and device selection to inspect a map.
- **Agent workflows** describe dependencies and execution findings. Keep architectural illustrations distinct from measured execution traces.

## Interaction and accessibility

Use labeled controls, visible focus rings, semantic headings and a text equivalent for chart values. Selected stages and chart controls expose their state to assistive technology. Give meaningful loading and error messages when data is unavailable.

Scrolling and hover effects support the visual narrative. Honor reduced-motion preferences. Keep explanatory text and navigation available when motion is disabled. Require confirmation for response decisions, expose source and scope labels, and identify sample data wherever it could be mistaken for a measurement.

## Asset credits and locations

| Asset | Source |
| --- | --- |
| Faceted prism artwork | Original AI-generated artwork created for KRONOS PRISM, served locally from `public/art/prism.webp`. |
| Product mark | Project-specific vector artwork in `public/mark.svg`. |
| Public diagrams | Project-specific SVG paths and CSS illustrations in `src/public/Exhibits.tsx` and `src/public/exhibits.css`. |
| Interactive charts and maps | Project-specific React components in `src/visuals/`. |
| Interface icons | Lucide React, ISC license. See the package license in the installed dependency. |
| Typefaces | Manrope and Space Grotesk, distributed via Fontsource. Their packages include SIL Open Font License notices. |

The supplied visual reference informed the lavender canvas, charcoal navigation and colorful card system. The project artwork, brand and cybersecurity examples are original to this frontend.
