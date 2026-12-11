# Deploying the small worker

The worker behind room codes, the relay, play by turn with a "your turn" notice, and saves by code (ruling 155). The owner has done the steps below: the worker runs at `https://capo-rooms.ada-arnote.workers.dev`, and the website names it from v0.13.0 (ruling 179). They stay here for deploying again or from scratch. Nothing secret is in this repository: keys are given to Cloudflare directly and kept nowhere else.

## What you need

- A Cloudflare account named "Arnote Studios" (ruling 153: never the owner's own name). Free plan only.
- Node.js 20 or newer on your computer. The deploy tool, `wrangler`, is fetched by `npx` when you run it; it is a tool on your computer, never part of the site.

## Steps

1. **Open the account.** Sign up at dash.cloudflare.com with the studio's email address. Choose the Free plan. **Do not add a card.** If sign-up asks for one, stop and bring it back (options.md decision 3).
2. **Choose the workers.dev name.** In the dashboard, Workers and Pages, set your `workers.dev` subdomain. Suggested: `arnote-studios` (if it is taken, try `arnote-games` or `arnotestudios`). It is part of the address players' browsers will reach (`capo-rooms.arnote-studios.workers.dev`).
3. **Log in from your computer.** In a terminal, in this folder (`server/worker`):
   ```
   npx wrangler login
   ```
   A browser page asks you to allow it. No account id goes in any file: wrangler remembers the login on your computer.
4. **Check, then deploy.**
   ```
   npx wrangler deploy --dry-run
   npx wrangler deploy
   ```
   The second prints the worker's address. Open `https://capo-rooms.<subdomain>.workers.dev/health`: it should show `"ok":true` and the four games with their rules versions.
5. **Notices (optional; everything else works without them).**
   ```
   node tools/keys.mjs
   npx wrangler secret put VAPID_PUBLIC
   npx wrangler secret put VAPID_PRIVATE
   ```
   Paste each value when asked. Do not save them anywhere else. A new pair later only means players turn notices on again.
6. **Try it from this computer (optional).** With the worker deployed, run the end-to-end test. It makes a room as the website would, joins it as the desktop app would, and plays a whole game through the room.
   ```
   node tools/e2e.mjs https://capo-rooms.<subdomain>.workers.dev
   ```
   It should end with "All passed." You can run it against `npx wrangler dev` too: `node tools/e2e.mjs http://localhost:8787`.
7. **Set the address, in one place.** Open `site/config.js`. Find `PLAY_ADDRESSES`. Put the address from step 4 in the entry named `worker`, like this: `address: "https://capo-rooms.arnote-studios.workers.dev"`. No slash at the end, no path.
8. **Build the pages.** From the top folder of the repository:
   ```
   node tools/bundle.mjs
   npm test
   npm run check
   ```
   The bundle writes the address into the rule of each live table page (Concerto of Conquest, Fable, Pastorale of Plenty, Rhapsody of Realms). The check stops if a page and the address disagree. The desktop app reads the same address: it lets its pages reach that address and nothing else.
9. **Publish.** Commit, then publish the website as usual. Build the desktop app as usual.
10. **The two-networks test.** This is phase 5's exit test. You need two devices on two different networks. For example: a laptop on home internet, and a second laptop or a phone on a phone's hotspot. Turn the phone's Wi-Fi off, so it really uses mobile data.
    1. On the first device, open the website, or the desktop app. Start a game of Pastorale of Plenty for two: you and a friend.
    2. Send the game's link to the second device, as usual. Open it there.
    3. On the first device, open Link play and choose **Play live by room code**. A six-letter code appears.
    4. On the second device, open Link play. Type the code under "Or join your friend's room" and choose **Join the room**.
    5. Both say "Live with ...: your browsers are joined through the room." Play the game to its end. Every move should show on the other device at once.
    6. At the end, both show the same result. Save the game on both, and compare: the two saves should be the same.
    7. Do it once more with the website on one device and the desktop app on the other.
    8. For real time: open Rhapsody of Realms, start a live game, choose **Play live with a friend**, then **Use a room code instead**. On the other device, choose Play live with a friend and type the code. Play until the clock runs out.
    If a side shows "Different versions", one copy is older: update it, then try again. If a side shows "The games no longer match", both records were saved: send them in.

## Staying at $0

- The Free plan cannot send a bill. Past its daily limits (100,000 requests a day for the worker and for Durable Objects; Durable Objects storage 5 GB) the worker answers with errors until 00:00 UTC, and the pages fall back to play by link.
- Never press "Upgrade" to Workers Paid, and keep no card on the account. Billing, Subscriptions should list only Free plans.
- Leave Cloudflare's relay (Realtime TURN) off for now. Its first 1,000 GB are free, but whether a Free account can be billed past that is not confirmed. Without it, rooms relay moves themselves, which stays inside the Free plan. If it is wanted later: create a TURN key in the dashboard (Realtime, TURN), then `npx wrangler secret put TURN_KEY_ID` and `TURN_KEY_TOKEN`.
- The optional rate-limit binding at the end of `wrangler.toml` stays commented out unless the dashboard shows it on the Free plan.

## Closing it, or deploying again

- **Close every room at once:** set `OPEN = "no"` in `wrangler.toml` and `npx wrangler deploy`. Pages fall back to play by link.
- **Delete everything:** `npx wrangler delete` removes the worker and all its rooms and saves.
- **After a rules version changes** (a game's `version` in `src/games/*/rules.js`), run `node tools/manifest.mjs --gen`, then deploy again. The worker takes its versions and rules hashes from the shared line (`src/core/line.gen.js`); nothing in it is kept by hand, and `npm test` fails if the two ever disagree. `/health` shows the line it was built from. A page with newer rules than the worker is refused by name ("the worker has version 7 of banners"), never played on old rules.
- **Stop using rooms without closing the worker:** set the address in `site/config.js` back to `""`, then `node tools/bundle.mjs`. The pages and the desktop app then reach nothing.

## What the worker keeps, and for how long

For the privacy note (options.md decisions 11 and 15). No internet address, name, email or seat key is ever written: addresses are counted in memory for rate limits and forgotten; seat keys and passwords are kept only as digests.

| What | Kept | Deleted |
|---|---|---|
| A live room: game, options, seed, seats' roles, moves, key digests | while in use | one day after the last move or visit |
| A room by turn: the same | while the game goes on | 90 days after the last move; a week after the game ends |
| A seat's push subscription (only if notices are turned on) | while the game goes on | when notices are turned off, the game ends, the push service withdraws it, or the room goes |
| A save by code: the save text, under a digest of its code | a year after it was last opened or written | then, or at once when the player drops it |
| Logs | none of ours (`observability` is off) | Cloudflare keeps its own as host |

## Trying it without Cloudflare

`node --test test/worker.test.mjs test/room.test.mjs` runs the worker against a stand-in for Cloudflare's runtime made from Node's own modules (`test/fixtures/workerd.js`). The room test has a website page and a desktop page play a whole game of each table game through a room, refuse a version they cannot share, and stop both on a forced split. `npx wrangler dev` runs the worker on your computer in Cloudflare's own runtime; then `node tools/e2e.mjs http://localhost:8787` plays a game through it.
