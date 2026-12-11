# The cold-player test of Capo

The owner's protocol for watching people who have never seen our games play Capo for the first time (ruling 173). It tests one thing: whether Capo can be followed. It is a gate on legibility, not a measure of fun.

- **Who runs it:** the owner, alone, with one person at a time.
- **How many:** five people, three at the very least.
- **What they play:** the frozen desktop beta, Capo with **no AI**.
- **How long:** forty minutes each, no help given.
- **What counts:** three questions, graded against the game's own save. The legibility gate passes when at least three people pass.
- **Where results go:** `release/people.json`, which `node tools/release.mjs --dry-run` prints beside the slip rule as information. People's scores never go in `release/standing.json`; that file takes scores only from cold reviews.

Print this page, or keep it open on another screen. Each person gets their own observer's sheet and question sheet (below): copy them.

## Who to ask

- Three to five people you ask yourself: friends, family, colleagues.
- They have never seen any of our games or pages, and have read nothing about them.
- At least one who plays strategy games, and at least one who does not.
- Adults, there by their own choice.
- We create no accounts and need none. Nobody signs up for anything.
- **No names are kept.** Each person is P1 to P5, in the order you see them. Any note that could name someone stays in your private notes, never in the repository.
- No payment is needed. A thank-you is your call.

## What to tell them first (the consent words)

Say this, or something close, before anything else, and wait for a yes:

> "I'd like you to try a game I'm making, for about forty minutes. I'm testing the game, not you: if something is confusing, that's the game's fault. I'll write down what you do and say, but not your name, and nothing about your computer. If you agree, the game can also keep a small log on this computer of which screens you open and when; never what you type. You can stop at any time, for any reason, and I'll throw away my notes if you ask. Is that all right?"

- If they say no to the session log, leave it off. The test works without it.
- If they are remote, they start the screen share themselves. Nothing is recorded without their yes; a recording, if any, is deleted once the sheet is filled.

## Before each session (2 minutes of setup)

- [ ] All sessions run on **one freeze** (`node tools/freeze.mjs`), the newest after the player-voice lanes merged. Note its version on the sheet.
- [ ] The app is unzipped on your computer or theirs, Windows.
- [ ] **No AI.** No key set, no AI connected. If the Game menu shows an AI connected, let it go.
- [ ] No Capo game in progress: start from the first screen. If a game is kept, save it elsewhere and choose New game.
- [ ] Capo's guide shows only on the first Capo game on a computer. Do not open it for them; note on the sheet whether it showed.
- [ ] **The session log**, if they agreed: in the launcher, For testers, *A session log, for a test*. **Wipe the session log** first (the last person's lines go), then switch on **Keep a session log for a test**. It starts when Capo's page opens.
- [ ] A clock you can read at a glance, this page, and a blank observer's sheet.

## The session: 40 minutes

**2 minutes of setup, 30 of play, 8 of questions.** Stop play at 30 minutes wherever they are.

**What you say, once:**

> "This is a story game about running a country. Please think aloud. I can't help, but you can stop whenever you like."

Then say nothing more until the questions, except to read out the current task again if they ask. Do not point, explain, or answer "what does this do?". A shrug and "what do you think?" is the most you give.

### The six tasks

Read them out one at a time, only when the last is done or abandoned after 5 minutes.

1. Start a Capo game in any scenario, as any country.
2. Do one thing for your own country, then move time forward.
3. Do one thing to another country, then move time forward.
4. Play on until a year has passed in the game.
5. Pick something that happened and find out why.
6. Save the game and leave.

If time runs out before task 6, save the game yourself after the questions (Menu, Save to a file) so you can grade against it.

## What to watch

Write as you go, in their words where you can. One sheet per person.

- The time each task starts and ends; any task abandoned.
- Every pause over ten seconds, and where their eyes or pointer went.
- Wrong presses; anything they tried that the game refused.
- The words they use for things (the map, a card, a gauge, the Ledger): these show what our labels fail to say.
- Whether they read the gazette, opened the Ledger or Why, opened Help or the guide.
- Moments of surprise, laughter or annoyance, and what caused them.
- **Anything that stopped them**: they could not go on without help. This is a *stopping fault*. Mark it clearly.

### The observer's sheet (copy one per person)

```
Person: P_     Date: ____-__-__     Freeze: ________     Surface: desktop
Plays strategy games: yes / no       Session log: on / off      Started: __:__

Task                                   Start   End     Done / abandoned
1. Start a game                        __:__   __:__   ________________
2. One thing for your own, advance     __:__   __:__   ________________
3. One thing to another, advance       __:__   __:__   ________________
4. Play on a year                      __:__   __:__   ________________
5. Find out why something happened    __:__   __:__   ________________
6. Save and leave                      __:__   __:__   ________________

Pauses over 10 s (time, where they looked):
Wrong presses, refusals:
Their words for things:
Read the gazette: y/n   Opened the Ledger: y/n   Opened Why: y/n   Opened Help or the guide: y/n
Surprise, laughter, annoyance (and what caused it):
Stopping faults (could not go on):
```

## The questions (8 minutes)

Ask after play, in this order. Write the answers down in their words. Do not say whether an answer is right.

1. *Who:* "Your last three orders or answers: who answered each, and what did they say?"
2. *Why:* "Pick one thing that happened. Why did it turn out that way?"
3. *While away:* "What happened in the world while you moved time forward that you did not do?"
4. "In one sentence, what story did you just have?"
5. "What was the most confusing moment?"
6. "Would you play again tomorrow? From 1 to 10, and why?"
7. Optional: "If a fuller version cost money, what would you pay for?"

### The question sheet (copy one per person)

```
Person: P_
1. Who answered your last three orders:
   Grade: right / partly / wrong
2. Why it turned out that way:
   Grade: right / partly / wrong
3. What happened while away:
   Grade: right / partly / wrong
4. The story, in one sentence:
5. Most confusing moment:
6. Play again tomorrow, 1 to 10:      Why:
7. (Optional) What they would pay for:
```

## Grading questions 1 to 3

Grade after the person has gone, against the game itself: the save is on the computer. Open it in Capo (Menu, Open a file) and read:

- **Who:** Actions, *What the rules made of your words*, and the Ledger's **Events** tab for each turn: the answers to their orders and cards, and who gave them.
- **Why:** the Ledger's **Events** tab, under **Why**: the things the rules decided, with the sums.
- **While away:** the Ledger's **Events** and **News** tabs for the turns they advanced: what other countries did.
- The **Chronicle** tab holds every turn, if you need to go further back.

Each answer is one of:

- **right**: it matches the save in substance (the who, the cause, or at least one real thing that happened abroad);
- **partly**: some of it matches, some is missing or mixed up;
- **wrong**: it does not match the save, or they could not say.

**A person passes with two of the three right and none wrong.** The legibility gate passes when at least three people pass.

## After each session

- [ ] Thank them. Offer the **take-home**: the tester's kit (`beta/TESTERS.md`) to finish Capo, and any other game, at home. Thirty minutes will not finish a Capo game. Their play record and feedback file, handed over by hand, count for "three people finish each game".
- [ ] If the session log was on: For testers, **Save the session log as a file** (it goes in the app's folder for reports, `%APPDATA%\overture-of-empires\saves\report`), move it into your private notes as `P_-session.json`, then **Wipe the session log**, and switch it off if nobody else is due today.
- [ ] Grade questions 1 to 3 against the save.
- [ ] Add a session to `release/people.json` (below). Write it the same day.
- [ ] Note any stopping fault for the fix round, with the time and the screen.

## Filling in release/people.json

One entry per person. No names and no free text: the words they said stay in your private notes.

```json
{
  "about": "...",
  "as_of": "2026-12-12",
  "freeze": "0.12.0-beta.2",
  "sessions": [
    { "id": "P1", "date": "2026-12-12", "surface": "desktop", "warm": true,
      "legibility": { "who": "right", "why": "partly", "away": "right" },
      "passed": true, "finished": ["game"], "again": 7 }
  ]
}
```

- `id`: P1 to P5. `date`: the day of the session. `surface`: `desktop`.
- `warm`: `true` if they play strategy games, `false` if not.
- `legibility`: `right`, `partly` or `wrong` for each of `who`, `why`, `away`.
- `passed`: two right and none wrong. The release tool works it out again from the grades and says so if they disagree.
- `finished`: the games they finished at home, from their play record, by the keys the play record uses (`banners`, `fable`, `glass`, `inch`, `game` for Capo, `margins`, `stacking`, `tile`, `garden`). Empty until their report comes in; add to it when it does.
- `again`: question 6, 1 to 10. Information only.

Then run `node tools/release.mjs --version 1.0.0 --dry-run`. Two rows say what the people show:

- `info  People: legibility gate  legibility: passes (3 of 4)`
- `info  People: finished each game  Concerto of Conquest 1, Shanty of the Shores 0, ...`

Neither row decides the verdict. "Phase 5's people tests" stays an owner's item: tick it yourself when three people have finished each game.

## How the results are used

| Result | Goes to | Effect |
|---|---|---|
| Questions 1 to 3, per person | `release/people.json` | The legibility gate: passes when at least three people pass. Information in the release table. |
| Games finished at home | `release/people.json` | The "three people finish each game" half of the desktop bar (ruling 159.7). You tick it. |
| Question 6 | `release/people.json` | Information only. Never a score in `release/standing.json`. |
| Stopping faults | the fix round | A website page with one cannot launch unmarked. |
| Observations | the fix round, then a short re-review on a fresh freeze | The re-review's cold score is what `standing.json` takes. |

Write the observations up as one review note in `docs/reviews/`, by person number, after the last session.

## Keeping it small and fair

- Friends are kind. Questions 1 to 3 are checked against the save, not taken on trust.
- Five people is a small sample: a gate on whether Capo can be followed, not on whether it is fun.
- Your presence changes how people play. The one fixed sentence and the silence keep that small.
- All sessions run on one freeze, so everyone sees the same Capo.
- Do a dry run on yourself first, timed, to check forty minutes holds.

## The session log, in short

- Off unless switched on in For testers. Capo only.
- It keeps, on this computer only, the seconds since Capo's page opened and a fixed name for what happened: the page opened, a scenario chosen, a country chosen, the first Advance and each Advance, an order from a card, a typed action understood or not (never the words), the Ledger, Why, Chats, Advisors or the guide opened, the game saved to a file, an error shown.
- At most 2,000 lines. No names, nothing about the computer, never what was typed.
- Nothing is sent. **Save the session log as a file** and **Wipe the session log** sit in For testers, under the play record.
