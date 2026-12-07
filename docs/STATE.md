# Current state

Last verified: 2026-12-07.

## Becoming Agential page (CURRENTS 2027 work sample)

The page is for the CURRENTS 2027 application, due 2026-12-08 at 11:59pm MST.

- **LIVE.** `https://subsense.art/becoming-agential/` returns 200 with the title "Becoming Agential — Reorienting Agency".
  - `https://subsense.art/version.json` reports revision `0fb1d2d`, which matches `main`.
- **Content and layout:** `site/studies/becoming-agential/narrative.json` holds the content and positions for plates 01–11. It is rendered by `layout.js` and `layout.css`; the moving landscape is `field.js`.
- **Plates 08–10:** the apparatus elements stand in single rows at one shared scale (`--u` in `layout.css`; `w` is real width in cm). They use the PNGs in `site/assets/apparatus-*.png`, trimmed to their visible edges.
- **Plate 07:** the stop motion stacks its three frames and switches between them. `method-sketch.svg` is the vector drawing of the hand sketch, in grey.
- **Plate 11:** the video and text are centred as a group, and the video's height matches the text column.
  - The CURRENTS statement is written as a proposal and names Morton's hyperobjects. Danny approved that wording.
- **Film sound:** sound plays after the first click or key press on the page, and the "Sound on/off" control shows its state.
- **Public scope:** the deck's proposal diagrams (plate 06) and the generated proposal drawings are not used, by Danny's decision.
- **Publishing rule:** the validation procedure is in `docs/PUBLISHING.md` under "Visual validation before publishing".

## HTTPS

**Working.** `gh api repos/dannySubsense/subsense/pages` reports `https_certificate.state: approved` for `subsense.art` and `www.subsense.art`, with `https_enforced: true`. `http://subsense.art/` returns 301 to https.

## Next entry point (hypotheses to re-check)

- Probe the live revision first: `curl https://subsense.art/version.json` against `git rev-parse origin/main`.
- Plate 09 elements may read as faded to Danny; at full opacity in Chrome on 2026-12-07. Ask him where he sees it.
- Plate 08's highlight deliberately dims the elements it isn't on; Danny may want that dimming removed.
- The stop-motion frames on plate 07 (`gesture-start/down/finish.jpg`) are three distinct images. If Danny still sees two, compare them in his browser.

## Push state

`main` and `origin/main` are both at `0fb1d2d`. This file and the PUBLISHING.md validation section are on branch `docs-state`, which merges through a pull request.
