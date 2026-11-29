# CX Live Tower

Chrome (and Arc) extension that overlays the **live top 20** of UCI Cyclo-cross World Cup races on top of HBO Max or any streaming site, as an F1-style timing tower: current lap, gap to leader or interval, position-change arrows, fastest lap (FL), and race groups.

Data comes from the official **Chronorace** live timing, the same feed embedded on the UCI website (`prod.chronorace.be`), polled every 3 seconds.

> The popup UI is in French. Button and setting names below are quoted as they appear, with a translation.

## Installation

1. Open `chrome://extensions` (or `arc://extensions` in Arc)
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and select this folder (`cx-live-tower`)
4. Pin the icon to the toolbar (puzzle piece → pin)
5. HBO Max tabs that were already open are picked up automatically (otherwise, reload the page)

After updating the files, click ⟳ on the extension's card in `chrome://extensions` / `arc://extensions`.

## Other sites than HBO Max

HBO Max works out of the box. For any other site (Sporza, VRT MAX, Eurosport, YouTube, NPO Start, france.tv…):
open the site → click the extension icon → **Activer sur ce site** ("Enable on this site") → accept the permission prompt.
The tower shows up right away, then automatically on later visits.
**Désactiver sur ce site** ("Disable on this site"), or ✕ on the site's chip, revokes the permission.

The extension only gets access to HBO Max and to the sites you enable yourself.

## Usage

- The tower follows the player into fullscreen. Optionally, it can be shown only when a video is detected on the page.
- The banner at the top of the popup tells you whether the tower is running on the current tab.
- **Auto** mode: today's event and the race currently in progress (re-checked every 45 s, so it should switch from one race to the next, though that switch hasn't been observed in real conditions yet).
- In the popup, you can force an event from the season calendar or a specific race (Elite, U23, Juniors), choose gap to leader or interval, and set the number of rows, side, vertical position and size.
- **Stream-delay sync**: video streams run behind live timing. Increase the delay (for example 30–45 s) until the tower's position changes line up with what you see on screen. The tower then replays the data with that delay, so it never spoils what's about to happen.

### Keyboard shortcuts

| Shortcut | Action |
|---|---|
| ⌥⇧T (Alt+Shift+T) | Show / hide the tower |
| ⌥⇧G (Alt+Shift+G) | Gap to leader ↔ interval |
| ⌥⇧↑ / ⌥⇧↓ (Alt+Shift+Up / Down) | Delay +5 s / −5 s |

To change them: `chrome://extensions/shortcuts`.

## Files

- `manifest.json`: MV3 extension manifest
- `background.js`: live timing and calendar requests, per-site activation, keyboard shortcuts
- `content.js`: polling every 3 s, delay buffer, fullscreen handling
- `tower.js`: tower rendering (Shadow DOM, no remote assets)
- `popup.html` / `popup.js`: settings
