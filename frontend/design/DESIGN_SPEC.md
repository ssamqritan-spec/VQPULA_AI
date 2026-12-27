# AD-X Universe X design specification

Figma was not connected when this was built, so no Figma file was edited. These files import into Figma by hand.

## Import
1. Drag `AD-X_desktop_figma.svg`, `AD-X_tablet_figma.svg` and `AD-X_mobile_figma.svg` onto a Figma page. Text and shapes stay editable; layers are named. The Commander and wheel are bitmaps. Effects (glows, chamfers, frame art) are simplified: use `screenshots/` as the visual truth.
2. Load `tokens.json` with a token plugin such as Tokens Studio, or enter the values as variables.
3. Drag `components/` in and turn each into a Figma component.

Suggested pages: `00 Foundations`, `01 Components`, `02 Desktop`, `03 Tablet`, `04 Mobile`, `05 Motion`.

## Layout
| Breakpoint | Navigation | Dashboard |
|---|---|---|
| 1200px and wider, landscape | full sidebar | one-screen cockpit: left / Commander / right, then 4 panels. Columns 21.5rem, fluid, 31rem |
| 761 to 1199px | icon rail | Commander full width, then two columns |
| 760px and narrower | drawer | one column: Commander, campaign and chat, overview, bots, widgets |

On wide screens the root font is `clamp(12.5px, min(.93vw, 1.66vh), 34px)`, so the whole cockpit scales from laptops to 4K TVs.

## Type
Space Grotesk 700 for titles, Manrope 600 to 800 for interface text, IBM Plex Mono 600 to 700 for data. Offline fallbacks: Outfit, Work Sans and a bundled IBM Plex Mono.

## Motion
| State | Commander | Wheel | Trigger |
|---|---|---|---|
| Idle | slow sway, breathing, blink flicker | 0.25 rad/s | default |
| Listening | head tilts, eyes brighten | 0.45 | command box focus, microphone |
| Thinking | looks up and aside, faint contours | 1.7 | order submitted |
| Searching | head sweeps, scan line | 1.1 + radar wedge | find / scan |
| Analysing | depth contour lines | 1.2, rings separate | report / analyse |
| Executing | energy pulse from chest | 1.5 + pulse ring | launch / pause / interval |
| Speaking | jaw moves, voice wave | 0.14 | reply |
| Error | red tint, small shake | 0.35, amber | empty or unknown order |

Head follows the pointer (maximum shift about 2% of image width). Reduced motion draws single still frames. Animation stops in hidden tabs.
