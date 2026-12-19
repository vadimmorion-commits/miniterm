# MiniTerm: decoration packs (holiday and mood packs) — brief for the artist / AI Studio

## What this is
MiniTerm (a terminal for Windows: dark and light themes, text and tabs) can show light **monochrome line drawings** along the edges of the window:
snowflakes at Christmas, hearts on Valentine's day, and so on. The user can turn them off, show them still, or animated.
You draw the pictures. **You write no animation code**: the motion is chosen from a fixed list of presets (below).

## The three hard rules
1. **Never get in the way of the interface.** The drawings live only along the window edges and in the corners; the middle is always free.
   They are small (12–44 px), thin and see-through (the app sets the transparency). They never take clicks.
2. **One colour only.** Every drawing uses `currentColor` and nothing else. The app sets that colour from the current theme (accent or text colour),
   so the same drawing looks right in all 18 themes, light and dark. No gradients, no fixed colours, no photos, no raster images.
3. **Pencil-line style.** Thin outline strokes (stroke-width about 1.2–1.6 in a 24x24 box), round caps and joins, `fill="none"`;
   small solid details with `fill="currentColor"` are fine. Simple shapes that stay readable at 14–30 px.

## What to deliver: one `.js` file per pack
A file like `docs/decor-packs/decor-winter-holidays.js` (see it, copy its structure). It is an ES module with one `export default`:

```js
export default {
  kind: 'decor',                       // always
  id: 'valentine',                     // unique, lower-case latin, no spaces
  title: 'День Святого Валентина',     // Russian title (shown in settings)
  strings: { 'День Святого Валентина': { uk: '…', en: "Valentine's Day" } },   // translations of the title
  dates: { from: '02-10', to: '02-15' }, // ONLY for holiday packs: it turns on by itself on these dates ("MM-DD", may wrap over the year end)
  items: [ /* 2–4 items */ ],
}
```

Each item:
```js
{ svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round">…</svg>',
  zone: 'sides',        // where: top | bottom | left | right | sides (left+right) | edges (any edge) | corners
  count: 8,             // how many copies at normal density (1–12; the user can make it fewer/more)
  size: [14, 28],       // px, min..max (12–44)
  motion: 'fall',       // preset, see below
  speed: 18 }           // seconds per cycle (optional; every preset has a good default)
```

## Motion presets (pick one per item)
| motion | what it looks like | good for |
|---|---|---|
| `fall` | drifts down along the side strips, slightly turning | snow, petals, leaves |
| `rise` | drifts up | hearts, bubbles, sparks |
| `drift` | slowly crosses the window along a top/bottom strip | clouds, ribbons, waves, birds |
| `float` | gentle hovering in place | balloons, flowers |
| `sway` | swings left–right | garlands, bells, tree, pumpkins on a thread |
| `twinkle` | fades in and out | stars, sparkles, fireworks |
| `pulse` | slowly grows and shrinks | hearts |
| `wave` | rocks sideways | sea waves, grass |
| `spin` | slow full turn | snowflakes, gears, flowers |
| `none` | does not move | corner decorations |

Use `fall`/`rise` with `zone: 'sides'` (so they travel down the side strips, not through the middle) and `drift` with `top` or `bottom`.
The **static** variant needs no extra drawing: the app freezes the same drawing at a random moment. Make sure the picture looks good frozen.

## Living details (optional, recommended)
- Parts of a drawing that should light up and fade one by one (tree toys, candle flames, stars on a garland): give them `class="glow"`.
  The app animates each such part separately with its own timing. It is applied only to copies drawn at 26 px or larger.
- The app already varies things by itself: every falling flake gets its own speed, uneven pace, sideways sway and (for some) a slow turn;
  bells swing from their top. So give an item a **range** of sizes (e.g. `[10, 30]`) and a few copies; do not draw variants by hand.
- Big and small copies of one drawing can be two items (e.g. big trees in `corners` with glowing toys, small ones along `bottom`).

- Objects that stand on the ground (trees, houses, mountains, grass, snowmen) go to `zone: 'bottom'` only, never to the top or the top corners.
  Things that hang or fly (bells, garlands, stars, balloons, hearts) go to `top`, `edges` or `sides`.
- The user has a global animation speed slider, so do not make anything frantic: a calm default speed is better.

## Packs wanted
**Holiday (with `dates`):**
- Christmas — dates `12-20`…`01-08` (the Christmas and New Year pack may be shared: stars, snowflakes, tree, bells, candles, gifts)
- New Year — `12-25`…`01-10` (stars, fireworks, clock at midnight, champagne glasses, confetti ribbons)
- Valentine's Day — `02-10`…`02-15` (hearts, arrows, envelopes, roses)
- 8 March — `03-05`…`03-09` (tulips, mimosa, flowers, butterflies)

**Optional, the user picks them (no `dates`):** neutral (dots, leaves, soft stars), fireworks, ribbons, flowers, sea waves, mountains.
(Optional packs can also be a little more calm: fewer copies, slower.)

## Checks before sending a pack
- Every `svg` has `viewBox`, uses only `currentColor` (no `#hex`, no `rgb()`, no named colours), no `<script>`, `<image>`, `<use>`, no `on…=` attributes.
- Looks good at 14 px and at 44 px, light-on-dark and dark-on-light.
- 2–4 items per pack, total weight of the file under 30 KB.
- Looks fine frozen (static variant).

## How the user installs it
Put the `.js` file into the plugins folder (⚙ → Appearance → "Decorations and holidays" → "Open plugins folder"), restart MiniTerm.
The pack appears in ⚙ → Appearance → "Decorations and holidays": Auto by dates / Off / Static / Motion, plus transparency, density and colour.
