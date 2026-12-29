# Animus Music Tech - the website

Live at **https://animusmusictech.com**. The old address, https://nafwise.github.io/animus-music-tech/, forwards there. Every push to `main` publishes the site.

It has these pages:

- what Animus Music Tech is about;
- Animus Engine Pro and its download;
- the showcase: practice sessions recorded in Animus, whose videos are on YouTube;
- the compatibility list: every controller Animus knows, and how far each has got;
- placeholders for Animus Music Mastering and Animus DAW;
- the feedback and tester questionnaire;
- the controller capture, which runs in the browser;
- the privacy policy and the legal notice (Impressum).

The site is plain HTML, CSS and JavaScript. It has no build step and no framework, and there is nothing to install.

## The files

| File | What it is |
|---|---|
| `index.html` | The landing page: what Animus Music Tech is, the vision, equality, the apps, the founder, the socials |
| `pro.html` | Animus Engine Pro: what it does (with pictures of the app, `assets/img/pro` - retake them when the app looks different), the guide inside it (`#guide`), the download buttons (Engine Pro's and Pro Lite's), Pro or Lite (`#editions`), requirements, FAQ, and the authenticity check (`#verify`) |
| `showcase.html` | The Showcase: the DJ's practice sessions recorded in Animus, each one a picture of its own (`assets/img/showcase`) until its play button loads the video from YouTube. See "The Showcase" below |
| `compatibility.html` | The compatibility list: a card for each controller, with what works on it, what's waiting for somebody to try it, and what isn't there yet. The app's guide links here too. See "The compatibility list" below |
| `mastering.html`, `daw.html` | Placeholders for Animus Music Mastering and Animus DAW, both in development |
| `feedback.html` | The feedback and tester questionnaire. It opens an email in the visitor's own email app |
| `capture.html` | The controller capture. It records what a controller sends (with Web MIDI) and hands it to the feedback page |
| `history.html` | The History Showcase: how Animus came to be, in the founder's own words, then a timeline of every stage with pictures (`assets/img/history`). The stages fade in as they scroll into view (`site.js`, `.reveal`) |
| `support.html` | Support me: the Ko-fi button, and the note that anything sent is a donation only. Every page's header links here with its "Support me" button |
| `privacy.html`, `legal.html` | The privacy policy and the legal notice (Impressum) |
| `404.html` | What GitHub Pages shows for a missing page |
| `assets/css/site.css` | All the styling. The colours are the variables at the top, in `:root`; the fonts are declared above them |
| `assets/fonts/` | Inter and Orbitron, served from the site, with their licences (SIL Open Font License) |
| `assets/js/config.js` | The settings: the releases repository, and the Legends count's starting point |
| `assets/js/site.js` | Used on every page: the menu, the year, the spectrum bars, the download buttons, the Legends count and the authenticity check |
| `assets/js/releases.js` | What's read from the GitHub releases: the newest installer, the Legends count, and the fingerprints the check compares with |
| `assets/js/feedback-mail.js`, `assets/js/feedback.js` | The feedback email (`feedback-mail.js`), and the page around it (`feedback.js`) |
| `assets/js/midi.js`, `assets/js/capture.js` | The controller capture: `midi.js` is the MIDI logic, `capture.js` is the page around it |
| `tools/serve.py` | A preview server, for this computer only |
| `tests/` | Tests for `midi.js`, `feedback-mail.js` and `releases.js`, and for the compatibility list |

## Preview it

```
python tools/serve.py
```

Open http://127.0.0.1:8765/, the site's root, as on the live site. Only this computer can see it, and Ctrl+C stops it. Use the server: the download buttons and the controller capture don't work when a page is opened straight from the folder.

## Test it

```
node tests/midi_test.js
node tests/feedback_test.js
node tests/releases_test.js
node tests/compatibility_test.js
node tests/showcase_test.js
```

## The compatibility list

`compatibility.html` says which controllers work, and how far each one has got. Change it whenever a board does: a new profile in the app, somebody's report from a real board, or a fix.

Each controller is one `<article class="board">`:

- **`data-status`** and the words in its pill: `works` (**Works**: somebody has played Animus on a real one), `try` (**Ready to test**: built from its maker's list, nobody has said how it plays yet) or `map` (**Yours to map**: no profile). Keep the ones that work first.
- **Its parts** (`<ul class="parts">`): `ok` for what somebody has seen work on a real board, `try` for what's built but not yet seen, `no` for what isn't there. A board nobody has played has no `ok` at all. When a report comes in, change only the parts it talks about.
- **The small line under its name:** since which version, and "better in V0.2.0xx" when the newest version changed it.

Then change the line at the top of the page ("As of Animus V0.2.026, 17 December 2026"), and run `node tests/compatibility_test.js`, which holds the pieces to each other. A new board also goes in `pro.html#controllers` (the Pioneer DJ line) and in the Animus-Releases README. The app's `Tools/release.py verify` warns when a profile in the app isn't on the list.

Never name a tester without their OK ("a DJ from Twitch").

## The Showcase

`showcase.html` shows the DJ's practice sessions, recorded in Animus. The videos are on the DJ's YouTube channel; the page never loads anything from YouTube until a visitor presses play (see "Keeping it right" below).

Each clip is one `<article class="clip">`:

- **The video:** `<div class="video" data-video="ID">`, where `ID` is the 11 characters after `v=` in the video's YouTube address. Inside it, a plain link to `https://www.youtube.com/watch?v=ID` holds the picture, the play button and the length. `site.js` swaps that link for YouTube's player when it's pressed. Leave the `list=` part of a YouTube embed code out.
- **The picture:** a still from the recording, made on this computer and kept in `assets/img/showcase` (1280 x 720 WebP, about 100 KB). Never use YouTube's own thumbnails: they would come from YouTube before anyone pressed play. For example, from the clip's own file:

  ```
  ffmpeg -ss 60 -i clip.mp4 -frames:v 1 still.png
  ffmpeg -i still.png -vf scale=1280:-1 -c:v libwebp -quality 72 assets/img/showcase/name.webp
  ```

  Take it from the file that went up to YouTube, not an older cut. A recording of the whole screen shows the window's title bar and the Windows taskbar: crop to the app first, for example `-vf crop=1792:1008:64:23,scale=1280:720` (King of My Castle x Lights is cut that way).

- **The words:** the date it was recorded and the app's version (both are on the screen in the recording), the two decks' tracks with their BPM and key, and a line on what to watch for. Credit the tracks as the decks show them.
- **The note under it** says that pressing play loads the video from YouTube, with a "Watch on YouTube" link. Keep both: they're the consent step.

Alternate `clip` and `clip flip`, so the videos swap sides down the page. Run `node tests/showcase_test.js` after a change.

## The Legends count

The home page shows how many people have downloaded Animus Engine Pro: the "legends". It adds up GitHub's download counts for every installer in the releases - Engine Pro's (`AnimusPro-Setup-*.exe`) and, from V0.2.024, Pro Lite's (`AnimusProLite-Setup-*.exe`). App updates download other files, so they never count.

The starting point is `legends` in `config.js`:

- **`notCounted`** is the developer's own test downloads from before the count started on 25 November 2026 (1), so it began at 0. To leave out another test download of your own, add 1.
- **`carried`** keeps the count right when an old installer is deleted. GitHub forgets a file's downloads when it's deleted, so add the installer's download count here first. `gh api repos/Nafwise/Animus-Releases/releases` shows the counts.

If GitHub can't be reached, the count stays hidden rather than showing a wrong number.

## The authenticity check

The Engine Pro page's "Check it's authentic" (`pro.html#verify`) tells a visitor whether their download is a real installer. PowerShell copies the file's SHA-256 fingerprint, they paste it in, and the page compares it with the fingerprints GitHub measured of every published installer (each release asset's `digest`). The fingerprints are never shown on the page, and what's pasted is never sent or kept.

- **A new release needs nothing here:** GitHub measures every file uploaded (Engine Pro's `AnimusPro-Setup-*.exe` and Pro Lite's `AnimusProLite-Setup-*.exe`), and the PowerShell line takes the newest installer's name - of the edition picked above it - from GitHub. The name written in `pro.html` is only what shows before GitHub answers; update it when a new full installer comes out.
- **It never calls a file fake without GitHub's fingerprints:** until they arrive, or if GitHub can't be reached, it says it can't check and points to the releases page.
- **A deleted installer no longer checks as authentic**, so delete one only when nobody needs it (like V0.2.016's).

## How feedback reaches you

Nothing on the site sends anything. "Email my feedback" opens an email to animusmusictech@gmail.com in the visitor's own email app, with their answers written in. They check it and press Send.

A mailto link can't carry a file, and some mail apps cut a long one off. So when there's a controller capture, or the answers are long, the page also saves one file to the visitor's Downloads folder: `animus-feedback-<date>.json`, with every answer and the full capture. The email asks them to attach it.

The address is written in three pages: `feedback.html` (the page reads it from its `feedback-address` link), `legal.html` and `privacy.html`. Change all three together.

## Keeping it right under German and UK law

The site follows the stricter German rules, because some of the people interested in it are in Germany:

- **Legal notice (Impressum, § 5 DDG and § 18 MStV):** `legal.html` has the provider's name, a postal address where post can be delivered (not a PO box), and the contact details. It's linked from every page's footer.
  - When the address changes, update `legal.html` and `privacy.html`.
  - The old address stays in this repository's history unless the history is rewritten.
- **Privacy policy (GDPR and UK GDPR):** `privacy.html`. Update it before adding anything that handles data differently.
- **No outside requests:** the fonts are served from the site, so no visitor is sent to Google for them. The only outside requests go to GitHub, which hosts the site; they are the pages themselves and the download button's release lookup. The one exception is the controller capture's **Upload to Animus**: only after the visitor ticks its consent box and presses the button, one request goes to Cloud Firestore (the Firebase project `animus-sysexdb`, in Frankfurt), as `privacy.html#capture` says. No Google script is loaded for it: the page posts to Firestore's REST API itself. The database's rules (in the app's repo, `Tools/Firebase/firestore.rules`) let a page add a capture and nothing else.
  The other exception is the Showcase's videos: only after the visitor presses a video's play button, that one video loads from YouTube's privacy-enhanced address (`youtube-nocookie.com`), as `privacy.html#videos` says. Until then the page shows this site's own picture and a plain link.
- **No cookies, and nothing stored in the browser:** the only exception is the controller capture's hand-over to the feedback page, which is strictly necessary (§ 25 TDDDG). Storing anything else, such as analytics, a "remember me" or a cache, would need a consent banner.
- **Never add without a consent step and a privacy-policy update:**
  - analytics;
  - embedded videos, posts or maps (YouTube, Instagram, Twitch, Google Maps): the Showcase's videos have both, the play button and `privacy.html#videos`;
  - Ko-fi's button or donation-panel widgets: the Support page's Ko-fi button is a plain link;
  - fonts or scripts from other sites.

  Plain links are fine.

## Publishing

The site is published by GitHub Pages from the `main` branch, folder `/`, of `Nafwise/animus-music-tech`. Push to `main`, and it's live a minute or two later.

- **The domain:** `animusmusictech.com`, registered at IONOS (12 December 2026; it renews every year there). The `CNAME` file names it, and the site lives at its root. Every page uses relative links, so they don't care; the exceptions are `404.html`'s `<base href="/">` and `BASE` in `tools/serve.py`.
  - **Its DNS, at IONOS (Domains & SSL > animusmusictech.com > DNS):** four `A` records for `@` (185.199.108.153, .109, .110 and .111.153) and four `AAAA` records (2606:50c0:8000::153, 8001, 8002 and 8003), GitHub Pages' addresses, plus `CNAME www` -> `nafwise.github.io`. GitHub sends `www` on to the bare domain. The mail records (MX, SPF, DKIM, DMARC, autodiscover) are IONOS's own and were left as they came.
  - **Verified for the Nafwise account** (GitHub Settings > Pages > Verified domains), so no other GitHub account can publish on it. That rests on one more record at IONOS, `TXT _github-pages-challenge-nafwise`: keep it, as GitHub checks it again from time to time.
  - **Order matters:** point the DNS at GitHub *first*, and only then add the domain to `CNAME`. With the domain set and the DNS still elsewhere, GitHub forwards every visitor to the wrong server (it happened for a few minutes on 12 December 2026).
  - **Giving the domain up:** delete `CNAME` first. Otherwise the old address forwards to a domain that no longer leads here.
  - **Without the domain** the site would be back under `/animus-music-tech/`: set both of those to that path.
- **`.nojekyll`** tells GitHub to serve the files exactly as they are.
- **https:** GitHub Pages serves over https (a free Let's Encrypt certificate for the domain and `www`, renewed by GitHub, with "Enforce HTTPS" on), which the controller capture needs, because browsers only allow Web MIDI on secure pages. If "Enforce HTTPS" is ever unavailable after a DNS change, wait until GitHub's DNS check passes (Settings > Pages), then remove the custom domain and add it again: that starts the certificate (it took seconds on 12 December 2026).

## When the logo and banner arrive

- **Logo:** every page's header has `<span class="mark-ring" aria-hidden="true"></span>`, the gradient ring. Replace it with `<img class="mark-img" src="assets/img/logo.svg" alt="">` (a note in `site.css` marks the spot). The browser tab's icon is `assets/img/favicon.svg`.
- **Banner:** the landing page's hero has a comment marking the spot, above `<div class="spectrum" ...>` (the moving bars). Replace that element with `<img class="banner-img" src="assets/img/banner.png" alt="Animus Music Tech">`. The `banner-img` style is already in `site.css`.
- **Link previews:** add `<meta property="og:image" content="https://animusmusictech.com/assets/img/banner.png">` to each page's head. Links shared on Instagram, Discord and similar apps then show the banner. `index.html` and `pro.html` already have `og:title` and `og:description`.
- **Colours:** the palette is the variables at the top of `site.css` (`--purple`, `--fuchsia`, `--cyan` and the rest). Change them there and the whole site follows.

## Fonts

Inter (weights 400-800) and Orbitron (600-800) are Google Fonts' Latin and Latin Extended cuts, served from `assets/fonts/`. Each file is one variable font that covers all its weights.

Both fonts are under the SIL Open Font License. Its text, with each font's copyright line, is in `assets/fonts/*-OFL.txt`, and must stay next to the font files.
