---
paths:
  - "**/*.{tsx,jsx,vue,svelte,astro,html,css,scss}"
---

# UI, motion, art and copy

## How UI work runs

- A polish or redesign pass across many screens follows the ui-pass skill; one screen or component is checked at phone and laptop width and stops there.
- Before building or reviewing a screen, state or motion, read the matching sections of the ui-pass skill's design guides (`uxpeak-design-guide` for layout, states and copy, `motion-ui-design-guide` for timing, easing and motion patterns), starting from each `AGENTS.md`; project rules win where they differ.
- Every screen, overlay and state sits in the project's screen list; a new one joins it, and a change that removes or renames a feature updates its entries in the same pass.
- Before calling UI done, every changed screen passes the UI check script, and you read 2x crops of each one for spacing, alignment and wrapping between each pair of blocks.
- Checks don't stand in for the user's eye: a variant that passed every check was still called ugly.
- Look and UX come first; speed work waits unless the page visibly stutters.
- Polish aims for cleaner, more uniform screens with better motion, not more motion everywhere; critics never score restraint up.
- Checks don't gate side-by-side alignment: measure each pair's visible top and bottom in one frame after entrance motion settles, counting any ring or outline drawn outside the box.
- Full-page screenshots in Chrome drop touch emulation, so touch widths are shot in a separate Chrome launched with `--blink-settings=primaryPointerType=2,availablePointerTypes=2,primaryHoverType=1,availableHoverTypes=1`, which serves touch widths only.
- Headless Playwright without `channel: "chrome"` renders WebGL in software, so its frame rates are wrong.
- Playwright's screencast caps any recording at about 22 unique frames a second.
- A dev server can serve stale CSS after many edits: check a computed style before trusting a shot.
- Mail is judged as Gmail shows it, with no web fonts and images blocked; the Gmail app's dark mode leaves a mail's colours alone, so forced-dark browser shots show problems readers don't have.

## Look

- Simple beats decorated: the smallest move that fixes the problem, like a plain list over ruled rows, or moving an element over adding boxes that break on edge cases.
- Calm but never empty: thin screens read empty, busy ones overdone; stop a pass when it stops improving.
- A page keeps one layout across its states: fill an empty column instead of moving what sits beside it, which reads as a layout shift.
- Sections the user approved stay as they are: options that add text to them or rearrange them read as damage, a move that leaves half a section empty reads worse than today, and a new direction has to beat the established frame clearly.
- Yellow on tags, cards or controls reads as a warning; keep gold and yellow for art.
- Red means danger or a miss and is never louder than its words: destructive buttons are a light red fill with red text, refused fields get a 1px red edge, warnings a thick red left bar.
- A form's Cancel is a secondary button, never red or bare text; red stays for actions that remove or withdraw.
- Status chips are flat with no outline, one tone per state; a picked tab, chip or segment gets an underline or a light fill, never a heavy dark block.
- Square badges and dots read clunky, even in a square design.
- List rows stay plain: no action buttons inside a row that already opens its item; a Buy control never sits on the thing it buys, and a pass or card appears only once the person holds it.
- A join between sections finishes its fade in empty space: each section's heading and content start on its own settled background.
- Decorations stay in proportion to the text beside them and off text and controls, where small marks read as buttons.
- Plain names over themed ones.
- Signed-in and admin screens are dense, uniform and built from the project's component library; a wide table scrolls sideways inside its column with edge shades, and features with no backend are not shown.
- Laptop dropdowns show a few rows and scroll inside; check how major modern sites and component library examples solve a pattern before inventing one.

## Controls

- Control heights come only from the shared components' size prop, on one visible scale such as 24, 28, 32 and 36px on desktop.
- Controls side by side share one height, so a button beside an input matches the input.
- A public page's one main action and the fields beside it use the largest size, 44px at every width.
- Fields fill their column, and a row's fields split it evenly unless their content needs otherwise.
- On touch screens (`pointer: coarse`) every control's touch area reaches 44px, through an invisible extension where it looks smaller, and inputs use 16px text so the page doesn't zoom; icon buttons keep their desktop size, and desktop keeps the dense sizes.
- The control confirms itself (Copied, Saved); no toast on top.
- Material effects on a control (gem facets, glass bars, cut stones) read as trash; materials go on art.

## Phones

- On a phone, panels opened from the nav cover the screen below it, never a floating box with the page at its sides.
- On a phone, long lists are one quiet line that opens in place.
- On a phone, actions open in a sheet with the main button in thumb reach, and taps don't flash or wait.
- Fix a jumping menu's placement instead of locking scroll.
- Phone users are the majority: no icon-only control for something they wouldn't recognise.
- Android Back closes an open overlay before it leaves the page; many UI libraries' dialogs and menus ignore it, and headless checks can't press Back, so test it on a real phone.

## Motion and art

- Better motion, not more: it marks a moment someone is watching (something landing, a check drawing); motion nobody watches is overkill, and content fading on a tab switch reads as lag.
- Never remove or weaken motion the user has seen and not rejected; fix the side effect instead, and "as it was" means identical.
- Entrance tweens never pass over headings or controls mid-flight, and everything looks finished as a still under reduced motion.
- Reduced motion is unknown during server render: neutralise motion in CSS under `prefers-reduced-motion` instead of gating classes in markup.
- No full-screen blend layers: one halved a page's frame rate.
- Exit keyframes need fill-mode forwards, or a closing popup flashes back to full opacity before it unmounts.
- A transition whose duration reads an undefined CSS variable doesn't run at all: define the token before using it.
- Tween an inner element, never one whose transform layout classes also set; animation libraries fold the two together.
- Scroll-scrubbed elements carry no CSS transition on the properties being scrubbed.
- Pick whatever library fits the effect (three.js, Lottie, Rive and the like) beside the project's main one.
- 3D stays light (voxels or low-poly) and never ships a heavy model for decoration.
- Free 3D packs read as stock toys next to custom art.
- A named material (emerald, glass) means its texture in the site's palette, not a flat colour.
- New art is drawn fresh for its section in the site's style, calmer rather than busier, and sharp at 1:1 on 1920 and 2560px screens.

## Copy

- Copy holds only what a person needs to act: no taglines or explainer lines, though why a step is locked, what to fix and what happens next are not explainer lines.
- Buttons name the action; link to live data instead of copying fees, counts or lists.
- Blunt and dry: an empty list says plainly what is empty plus a short dry joke, jokes don't share one shape, and search or filter misses stay plain.
- Never show people the internals: no vendor or partner names, sync times or how checks work; a wait says only that it's being checked and how they'll hear back.
- Pages load quietly with one Loading line; a placeholder that sketched the page was turned down.
- Labels are short and distinct, never literal descriptions or near-synonyms (Silent and Mute).
