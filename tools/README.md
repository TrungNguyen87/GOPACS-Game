# Tools to check the game

For whoever works on the game. You need none of this to play it.
*Gereedschap om het spel te controleren. Om te spelen heb je dit niet nodig.*

They use the browser of [Playwright](https://playwright.dev). In a cloud session of Claude Code it is already there. On your own computer you install it once:

```bash
npm install --no-save playwright && npx playwright install chromium
```

| Question | Command | Time |
|---|---|---|
| Does every step fit on every screen, in both languages? | `npm run screens -- build`, and then `npm run screens -- check phone`. In place of `phone` also `wall` (the big screen) and `control` | 4 minutes for the phones, 1½ for the others |
| What does a step look like? | `npm run screens -- photos wall photos 1920x1080 'n=12' nl 'auction:winter/open start'` | seconds |
| Do the pictures in the guides show the game as it is now? | `npm run pictures`, and then `npm run pdf` | 20 seconds |
| Does the trial page work? | `npm run trial`, and then `node tools/trial/try.cjs nl 1440x900 photos` | 1 minute |
| Does every button and key of the control screen work? | `npm run dev`, and in a second window `node tools/games/by-hand.cjs nl` | 2 minutes |
| How long does an automatic game take? | `npm run dev`, and in a second window `node tools/games/automatic.cjs 45 100` | as long as the game: 24 minutes |
| Does a whole game go well for a game master and five players, also when phones drop out? | `npm run dev`, and in a second window `node tools/games/rehearsal.cjs` | 5½ minutes |
| Does anything break when people do anything at any moment? | `GAMES=400 npx vitest run tests/core/chaos.test.tsx --project core` | 2 minutes |
| Is the tutorial video still true to the game? Make it again in both languages. It needs a voice as well: see the top of `tools/video/make.cjs`, and `narration.cjs` for the words. | `npm run dev` in a copy of the project, and here `node tools/video/make.cjs` | 20 minutes |

Everything that they make goes to `tools/out`. Git ignores that folder. What you can add to a command is explained at the top of each file.

## What the check of the screens finds

`tools/screens/fit.js` says what the words in the list mean. This is what was found in version 0.2.4, and accepted:

- **Big screen**: nothing.
- **Control screen**: only `CARD`, on phones and in a window of 900 × 700. There the text for the game master scrolls inside its card. On a laptop nothing scrolls.
- **Phones**: only `SCROLL`. On a phone of 320 pixels wide and on a phone held sideways that is normal. On other phones it is the last page, which is there
  to read, and at most 29 pixels in a few other steps.

Anything else is new. Take a photo of that step, and look at it.

`never-shown-….txt` lists sentences that were on no screen in any of these games. They were not checked, so look at them when you change them.
