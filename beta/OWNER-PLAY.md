# Phase 5: the owner's own play

The owner's checklist for phase 5, "play and review". Tick each box as it is done. Phase 5 ends when three people finish each game; the owner is one of them.

Before you start: build the frozen beta, unzip it on a clean profile, and keep **Settings, Your play record** open between games. Save a report at the end of each session.

## Every game, to its end

Play each to a win or a loss in the desktop app. Note any trouble in Tell us what happened as it comes.

- [ ] Concerto of Conquest
- [ ] Shanty of the Shores
- [ ] Pastorale of Plenty
- [ ] Rhapsody of Realms
- [ ] Capo, the story game (an ambition met, or the country lost)
- [ ] Envoy Ensemble (early)
- [ ] Arpeggio Ascent (early)
- [ ] Masonry Melody (early)
- [ ] Floral Harmony (early)
- [ ] Your play record says 9 of the 9 games.

## Fifty Capo turns on two AIs

- [ ] Fifty turns of Capo with the first AI service.
- [ ] Fifty turns of Capo with the second AI service.
- [ ] The AI desk's cost panel looks right after each run.
- [ ] Any turn that read badly is noted, with its turn number.

## The phone pass of the website

At about 375 px wide, or on a real phone, through `node tools/serve.mjs --lan`:

- [ ] The front page: every link opens its game.
- [ ] Each table game starts and plays a few turns.
- [ ] Capo reaches its first turn.
- [ ] No page scrolls sideways, and every button can be pressed.

## The two-networks game

- [ ] One live game between two computers on two different networks (for example, home broadband and a phone's hotspot), played to its end.
- [ ] Both sides end on the same result, with no "no longer match" stop.

## The Traditional skin, for testing

The Traditional skin says each table game in the plain words of its family of games (territories and armies, settlements and roads, followers and fields) and puts on the Traditional board look. It changes the words and the look only. The rules, saves, links, replays and hashes stay the same, so a game started in one skin goes on in the other.

- In the app: run a test build (not packaged, or with OVERTURE_DEV=1). Open Settings in the launcher and choose Traditional (for testing) under Words and look. Every game uses it. Each table's Settings has the same choice, for one game at a time.
- On the website: open any table game with `?test=1` at the end of the address. The browser keeps the flag, so later visits need no address. Then choose Traditional (for testing) under Words and look in the table's Settings. A small Testing switch at the bottom of Settings turns the flag off and on again; `?test=0` turns it off too.
- Back to normal: choose Our own. The board look stays until you pick another in Board style.

## After

- [ ] Save a report, and gather the testers' reports and feedback files.
- [ ] Sort the feedback by how bad: blocking first.
- [ ] One fix round.
