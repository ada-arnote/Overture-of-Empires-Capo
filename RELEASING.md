# Releasing

How a version of Overture of Empires: Capo goes out. A version is a commit on `main` with a tag (`v0.5.0`), an entry in `CHANGELOG.md`, and the same number in `package.json` and `site/config.js`. The web address serves `site/` and `play/` from `main`, so a push to `main` is a release: nothing goes there that has not passed this list.

**Which number.** The last number for fixes and balance changes (`v0.4.4`); the middle one for a finished phase or new things to play (`v0.5.0`). A tag, once pushed, never moves: if a release is broken, fix it in a new version, as v0.4.4 fixed Pastorale of Plenty.

## The checklist

Copy this into the pull request or your notes and tick it as you go.

**Before**
- [ ] The work to release is merged, and your copy of `main` is up to date with nothing uncommitted (`git status` is clean).
- [ ] Version bumped in both places, to the same number: `"version"` in `package.json` and `VERSION` in `site/config.js`.
- [ ] `CHANGELOG.md`: the Unreleased notes become `## vX.Y.Z (date): a short title`, in plain words, under **Players** and **Contributors**, with any **Known problem**. Players first: what they will notice, not which files changed.
- [ ] The front page's three "What is new" cards (`site/index.html`, `#news`) show the newest entries players will care about.

**Build and gate**
- [ ] `node tools/bundle.mjs`, so every page in `play/` is rebuilt and stamped with the fingerprint of its code. Commit `play/` with the change; the GitHub check fails if the built pages differ from the source.
- [ ] `node --test test/*.test.mjs` passes.
- [ ] `node tools/check.mjs --release` ends in "All clear" (the everyday gate, plus the licence file and the source address).
- [ ] If rules or bots changed: `node tools/fair.mjs` (every game, rule set and seat count over 1,000 bot games) passes, each within ten points; and `node tools/browsers.mjs` if anything in `src/core` changed.

**In a browser**
- [ ] `node tools/smoke.mjs` passes: every built page and the front page open in a headless Chrome or Edge, Play is pressed where there is one, and there are no console errors, uncaught exceptions, page-rule refusals or failed requests. It needs Chrome or Edge installed; give another with `--browser path`.
- [ ] By hand, with `node tools/serve.mjs` (`--lan` to reach it from a phone), start every game and play a few turns, at desktop width and at phone width (about 375 px, or a real phone):
  - [ ] Concerto of Conquest
  - [ ] Shanty of the Shores
  - [ ] Pastorale of Plenty
  - [ ] Rhapsody of Realms
  - [ ] Capo, through the setup wizard to Begin and the first turn
  - [ ] the world map (`play/world.html`)
  - [ ] the front page: every link opens its game, and the footer shows the new version
- [ ] One double-click page from `dist/` (made by the bundle) opens with no server and starts.

**Out**
- [ ] If the AI guide (`site/aiguide.js`) or the services' default models (`site/ai.js`) were last checked more than a month ago, re-check each service's own pages, update the facts and models, and set `CHECKED` to today. Free tiers change often.
- [ ] Commit, with the version in the title: `Short summary of the release (vX.Y.Z)`.
- [ ] Tag that commit: `git tag -a vX.Y.Z -m "Short summary"`.
- [ ] Push `main` and the tag to the public repository (for example `git push origin main` and `git push origin vX.Y.Z`).

**After**
- [ ] The GitHub checks for that push are green: the tests, the gate, built pages matching the source, and every page starting in a browser.
- [ ] The live site (the address in `site/config.js`, `SITE_URL`) shows the new version and build in the footer once the host has updated, which can take a few minutes. Reload without the cache if it still shows the old one.
- [ ] On the live site, open every game and press Play, on a computer and on a phone.
- [ ] If anything is wrong, fix it in a new patch version through this same list; do not move the tag.

## Freezing a beta

A beta is a build that holds still while it is reviewed. It is made once, from one clean commit on `stage-0`, and hashed, so anyone can tell whether what they look at is what was frozen.

**The rule.** While a review runs, nothing merges to `stage-0`, except the fix round after it. Work goes on in branches and waits.

**The number.** A beta takes the next middle number and its own count: `0.12.0-beta.1` for `beta-1`, `0.12.0-beta.2` for `beta-2` (`--version` gives another). Only the frozen copies carry it. `package.json` and `site/config.js` keep their numbers until the release itself. The desktop shell keeps its own version (`desktop/package.json`).

1. Merge what the beta holds into `stage-0`. `git status` is clean: no changes, no new files. The freeze refuses a dirty tree.
2. `npm test`, `npm run check` and `node tools/smoke.mjs` pass.
3. Look at the website as it will ship, with the trim on: `node tools/trim-preview.mjs --out <a folder outside the repository> --check`. It copies the website, turns `WEB_TRIM` on in the copy only, builds its pages again, runs the gate's tests in the copy, then `tools/smoke.mjs --root <copy> --links`: every page starts, and Capo-set and desktop-tier links open as replays with the gate's line. Add `--serve` to click through it.
4. Freeze: `node tools/freeze.mjs --name beta-1` (with `--electron <Electron's dist folder>` if `desktop/node_modules` has none). It writes, by default in `../capo-frozen/beta-1` beside the repository:
   - `desktop/Overture of Empires/`: the desktop build;
   - `website/`: the trimmed website;
   - `Overture of Empires beta-1.zip`: the desktop build, for testers;
   - `FROZEN.json`: the name, the version, the date, the commit, and the SHA-256 of every file of the build, the website, the zip and the tree.
   In both copies the shown version reads `0.12.0-beta.1 (beta-1, frozen <date>)`: the website's footers and front page, the app's About and Home.
5. Tag the frozen commit (`git tag -a v0.12.0-beta.1 <commit> -m "beta-1"`), and hand out the zip. The website copy is served with `node tools/serve.mjs --root <folder>/website`.
6. Before the review starts, and whenever in doubt: `node tools/freeze.mjs --verify <folder>`. It hashes the frozen folder and the current tree again and says what moved. "Nothing moved." means the review looks at what was frozen.
7. After the review: one fix round merges. If another look is needed, freeze again as `beta-2`.

## Releasing the desktop app (1.0)

Desktop 1.0 goes out as a release on the code host: a zip of the Windows build, with its SHA-256, and notes. The same commit turns the website's trim on (`WEB_TRIM`), takes every `noindex` out, and rolls "Late 2026" forward, so the website is listed as the app's companion on the day the app is out. There is no paid certificate (ruling 159). Each release is the owner's to approve. Nothing here pushes, tags or publishes by itself.

**The slip rule.** A page under its bar launches marked early. If Capo in the app is under its bar, there is no launch. The bars are 8 for the desktop app and 7 for the website. `release/standing.json` holds each page's latest cold-review score; update it from each new review's score lines, and say which review in `as_of`. A page with no score yet counts as marked early.

**The rule for "Late 2026".** The present-day start moves to the first day of the release month and takes its name from it: January to April is "Early", May to August is "Mid", September to December is "Late", then the year. Released in May 2027, it is "Mid 2027: the world as it stands", from 1 May 2027. Its id stays `late-2026`, so saves and links still open it. The tool renames it everywhere it is written in `src/`, `site/`, `desktop/` and `test/` (never in `src/shelf/` or the CHANGELOG). Its leaders and facts are not changed by the tool: the "Holders as of" line in `src/story/authored.js` must be no more than 31 days before the new start, or the dry run fails that row.

**The trim follows the app's version.** From the desktop app's 1.0 on, `WEB_TRIM` must be on; before it, off. The tests that guard the switch read that rule, so the release commit passes them.

**Marked early.** `tools/early.mjs` writes `site/early.js` from `release/standing.json` (so does `tools/bundle.mjs`): the pages under their bar, or with no score yet. A page on that list shows a small "Early" badge and one line, "Early: still being polished": on the front page's game cards, in a game page's footer or credit line, and in the app's own list. `MARK_EARLY` in `site/config.js` is off in the repository; the dry run turns it on in the release's copy.

**The download page.** `site/download.html` says what the app is, what it needs, the first-run note below, how to check the SHA-256, and the licence. In the repository it says "Not out yet" and has no link. The dry run switches it in the copy: the link to the zip on the code host's release (`desktop-vX.Y.Z`, from the repository's remote), the zip's size and SHA-256, and the front page's desktop-app box pointing to it. The app's own copy of the page cannot carry its zip's hash, so it points to `SHA256SUMS.txt` on the release page.

1. The fix round is merged, and `release/standing.json` has the latest scores.
2. "Late 2026"'s leaders and facts are checked against the news of the release month, and its "Holders as of" line says so.
3. The dry run, from a clean tree:
   `node tools/release.mjs --version 1.0.0 --web-version 0.12.0 --electron <Electron's dist folder> --dry-run`
   (`--date YYYY-MM-DD` for another release day; `--out <folder>` for a folder of your choice outside the repository). It copies the tree to a temp folder, makes the release changes there, builds `play/` again, then runs the gate (`check.mjs --release`), the tests, `smoke.mjs --links` and the trimmed-site check in the copy. It builds the app, zips it, writes `SHA256SUMS.txt`, drafts `RELEASE-NOTES.md` from the CHANGELOG's Unreleased notes, and writes `release.patch`: the release changes, to apply on `main`. It prints a go/no-go table, with the owner's items unchecked, and the pages that would launch marked early.
4. Read the table, the patch and the draft notes. Put the notes in your own words. Install the zip on a clean Windows account and start it once.
5. The owner's items, in this order:
   - [ ] The update signing key made and kept offline; its public key in `desktop/keys/update-keys.js`; `CHANNEL_URL` set in `desktop/updates.js` (and the channels made, `desktop/depot/FORMAT.md`). Changes here mean a new dry run.
   - [ ] The room server deployed (`server/worker/DEPLOY.md`), and its address in `site/config.js`. A new dry run after.
   - [ ] Phase 5's people tests: three people finish each game; a live game finishes across two real networks.
   - [ ] The owner's approval: the last dry run says GO for the owner, and you are content with it.
6. Publish, by hand, with the commands the dry run prints (apply the patch on `main`, commit, tag `vX.Y.Z` for the website and `desktop-vX.Y.Z` for the app, push, then make the release with the zip, `SHA256SUMS.txt` and the notes). Then the **After** list above, and the download page.
7. A week of watching feedback, with no new features. Fixes go out as patch versions through this same list.

### The download page's note on the first-run warning

Draft text, for the download page:

> **Windows may warn you the first time you start it.**
>
> When you open Overture of Empires for the first time, Windows may show a blue box that says "Windows protected your PC", and that the app is from an **unknown publisher**.
>
> To start it: choose **More info**, then **Run anyway**. Windows remembers your choice, so you only do this once.
>
> **Why it says this.** Windows trusts apps that are signed with a paid certificate, which costs money every year. The app is free and made by a small studio, so we do not buy one. The warning means Windows does not know us yet. It does not mean anything is wrong with the app.
>
> **To check your download is ours,** compare its SHA-256 with the one on the release page (in PowerShell: `Get-FileHash "Overture-of-Empires-1.0.0-windows.zip"`). The source code is public, under the GNU Affero General Public License, so anyone can read it.
>
> Only download the app from our release page. If a copy comes from anywhere else, do not run it.
