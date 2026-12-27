# AD-X Universe X: Command Centre (frontend simulation)

## Run (Windows)
1. Extract the ZIP and open the `AD-X_UNIVERSE_X` folder.
2. Double-click `index.html`. No install or build step.
Optional local server: `py -m http.server 5500`, then open http://127.0.0.1:5500

Internet is only used for the Google Fonts (Space Grotesk, Manrope). Offline, bundled fonts are used.
On a 4 GB machine set Settings > Graphics quality > Low. Add `?nowebgl` to the address to test the fallback.

## Folders
    index.html
    css/     base.css, components.css, layout.css
    js/      app.js, engine.js, commander.js, visuals.js, data.js, assets.js (embedded textures)
    assets/  images/, icons/ (favicon, panel frame), fonts/
    design/  Figma-importable SVGs, components, tokens.json, DESIGN_SPEC.md, screenshots/

## Implemented
- Commander VQPULA: 2.5D WebGL from your image and a hand-built depth map: head tracking, breathing, eye glow, jaw movement, halo and energy rings, 8 states. It is not a full 3D model (no GLB was supplied).
- CSS parallax fallback when WebGL is unavailable.
- 3D-projected thinking wheel, bot wheel, animated charts, dot-matrix reach map, panel tilt, button press.
- Working views: Dashboard, Campaigns, Communities, Analytics, Bot workforce, Chat history, AI wheels, Settings, Integrations, System logs, Help.
- Campaign create / select / pause / resume / stop, schedule add and toggle, community search / shortlist / approve / reject.
- Typed orders, browser speech output and voice input (where the browser supports it), log export.
- Data saved in the browser, with reset. Reduced-motion option.

Written in plain JavaScript and WebGL: no Three.js or GSAP, so there is nothing to download.

## Needs a backend
- AI command interpretation (today: keyword matching in `js/app.js`, `interpret()`).
- Real community discovery, approvals and delivery to Telegram, Meta and WhatsApp.
- A scheduler that runs while the browser is closed.
- Real analytics, reach, bot status and activity events.
- Sign-in, permissions and rate limits.

All numbers and communities are sample data (`js/data.js`). Nothing is posted anywhere.

## Commander image
`assets/images/commander.webp` is your original. To use another, replace it and `commander-depth.png` (red = depth, green = head, blue = subject), adjust eye and mouth positions in `js/commander.js`, and regenerate `js/assets.js`.
Check that you have the right to use the image before publishing the project.
