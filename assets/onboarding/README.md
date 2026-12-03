# Landing screen backgrounds

Four photographs, cross-faded behind the welcome screen with a slow Ken Burns drift.

All four are **CC0 / public domain**, free to use commercially with no attribution required.
They were found through the [Openverse](https://openverse.org) API, filtered to `license=cc0,pdm`.

| File | Subject | Source |
| --- | --- | --- |
| `hero-1.jpg` | Barbell plate, monochrome | rawpixel (CC0) |
| `hero-2.jpg` | Dumbbell rack, shallow focus | rawpixel (CC0) |
| `hero-3.jpg` | Reaching stretch by a lake | StockSnap (CC0) |
| `hero-4.jpg` | Reaching stretch on steps | StockSnap (CC0) |

Each is centre-cropped to 1080×1920 and saved as progressive JPEG at quality 72: about 150KB
apiece, so the whole set costs roughly 0.6MB of the bundle and needs no network at runtime.

Pick images whose subject sits in the **upper half**. The bottom of the screen is the headline
and the buttons, so anything low in the frame is hidden behind them: a yoga shot with the figure
near the bottom was swapped out for exactly that reason. Textural close-ups work at any crop.

To swap one out, drop a replacement at the same path and keep the name; `LandingScreen.tsx`
lists them in `HEROES`. Anything you add should be CC0, your own, or otherwise licensed for
redistribution: the images ship inside the app binary.
