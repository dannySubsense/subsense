# Current state

Last verified: 2026-12-08.

## Becoming Agential page (CURRENTS 2027 work sample)

The page is the work sample for the CURRENTS 2027 application, which Danny submitted on 2026-12-08. The live page is what the jury sees.

- **LIVE** at `https://subsense.art/becoming-agential/` with the title "Becoming Agential — Reorienting Agency". It is the official page: open to search engines, with a "subsense•art" link home in its top control row.
  - `https://subsense.art/version.json` reports the live revision, which must match `main`.
  - The page is built from `site/studies/becoming-agential/field.html` into `becoming-agential/index.html`; its files stay in `studies/becoming-agential/`, found through `<base>`. No page is served under `studies/`.
- **Content and layout:** `site/studies/becoming-agential/narrative.json` holds the content and positions for plates 01–11. It is rendered by `layout.js` and `layout.css`; the moving landscape is `field.js`.
- **Plates 08–10:** the apparatus elements stand in single rows at one shared scale (`--u` in `layout.css`; `w` is real width in cm). They use the PNGs in `site/assets/apparatus-*.png`, trimmed to their visible edges.
- **Plate 07:** the stop motion stacks its three frames and switches between them. `method-sketch.svg` is the vector drawing of the hand sketch, in grey.
- **Plate 11:** the video and text are centred as a group, and the video's height matches the text column. The video keeps at least `--gap` (64px, in `layout.css`) from the text and is never narrower than the text block. When it does not fit beside the text, it slides left, as far as the page's left edge, then shrinks down to the text block's width; narrower than that, it moves below the text, exactly as wide as the text block. Text and video then make one column, centred across the page. Where that runs past the page (windows about 1600×1000 and smaller), the plate scrolls: the wheel and the arrow keys scroll it to its end before moving to another plate.
  - The CURRENTS statement is written as a proposal and names Morton's hyperobjects. Danny approved that wording.
- **Film sound:** sound plays after the first click or key press on the page, and the "Sound on/off" control shows its state.
- **Public scope:** the deck's proposal diagrams (plate 06), and the generated proposal drawings are not used, by Danny's decision.
- **Publishing rule:** the validation procedure is in `docs/PUBLISHING.md` under "Visual validation before publishing".

## Front page (subsense.art)

- Passages and Archive list only published entries; Becoming Agential links to `becoming-agential/`, and `#entry/becoming-agential` forwards there.
- Archive, About and every unpublished entry show "Subsense is being rebuilt." (approved by Danny) with the Becoming Agential card.
- The sheet videos are web encodes with metadata removed; a first-frame poster and a matching grey backdrop show until the video plays.
- Front-page scripts, styles and modules carry the revision (`?v=`), so a reload after a publish runs the new code. A page left open from before a publish keeps its old code until reloaded.

## HTTPS

**Working.** `gh api repos/dannySubsense/subsense/pages` reports `https_certificate.state: approved` for `subsense.art` and `www.subsense.art`, with `https_enforced: true`. `http://subsense.art/` returns 301 to https.

## Next entry point (hypotheses to re-check)

- Probe the live revision first: `curl https://subsense.art/version.json` against `git rev-parse origin/main`.
- Plate 09 elements may read as faded to Danny; at full opacity in Chrome on 2026-12-07. Ask him where he sees it.
- Plate 08's highlight deliberately dims the elements it isn't on; Danny may want that dimming removed.
- The stop-motion frames on plate 07 (`gesture-start/down/finish.jpg`) are three distinct images. If Danny still sees two, compare them in his browser.

## Push state

`main`, `origin/main` and the live site are at the same revision; check with `curl https://subsense.art/version.json`.
