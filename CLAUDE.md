# Working on this project

A learning game about GOPACS for a whole room: a control screen for the game master, a big screen for everybody, and a phone for each player.
Why things are as they are, what has been tested and what is still open: @MEMORY.md

## Rules

- **Everything exists in Dutch and English**: screens, cue cards, guides. Change both in the same commit. Tests compare them.
- **The words are fixed.** Use the pairs of terms in `docs/DESIGN.md`. English: *game master, control screen, big screen, call*. Dutch: *spelleider, regiescherm,
  groot scherm, afroep*. Players are *you* and *je*. Short sentences, everyday words.
- **The step names are the same everywhere**: control screen, run sheet and the guide for the game master. They come from `src/client/control/cues.*.ts`.
- **Do not give away the second goal of level 2** (every MW needs its opposite elsewhere) in any text for players before the step `debate:late/shown`. The words
  *balance* and *balans* give it away as well.
- **Facts need a source.** `docs/DESIGN.md` lists what is real and what is a rule of the game. GOPACS Auctions awards contracts. It does not sell electricity, and it is not
  the day-ahead auction.
- **The server decides.** A view contains only what that screen may show. A right answer is never in the view of a phone or the big screen before it is shown.
- **No personal data**: a first name in the game, and nothing else. No names or addresses of people in this repository.
- **Old phones count.** Nothing newer than iOS 16.0: no lookbehind in regular expressions, and no style rules without a fallback.
- **Never deploy during a game.**

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Build, and run everything on http://localhost:8787 |
| `npm test` | All tests. One file: `npx vitest run tests/core/plan.test.ts --project core` |
| `npm run typecheck` | TypeScript |
| `npm run crowd -- http://localhost:8787 CODE 30` | Thirty players who play by themselves |
| `npm run pdf` | Makes the PDFs in `docs/` again after a change in a guide |

Before a commit: `npm run typecheck`, `npm test` and `npm run build`. Describe the change in `CHANGELOG.md`, and update `MEMORY.md` when a decision or the status changes.
