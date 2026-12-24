# Go on in a new session

Start a new session in Claude Code on this repository, and paste the text below. Replace the last line by what you want to do.

*Begin een nieuwe sessie in Claude Code op deze repository, en plak de tekst hieronder. Vervang de laatste regel door wat je wilt doen.
Je mag die regel ook in het Nederlands schrijven.*

```text
This repository holds "Hold the line" / "Blijf aan de lijn": a learning game about GOPACS for a whole room, with a
control screen for the game master, a big screen for everybody and a phone for each player. Version 0.3.0 is complete
in Dutch and English, and everything is on the branch main. It is not online yet, and no real audience has played it.

Before you change anything:
1. Read CLAUDE.md, MEMORY.md and TODO.md. They hold the rules, the reasons behind the decisions, the lessons and the open points.
2. Run `npm ci`, and then `npm run typecheck`, `npm test` and `npm run build`. All of it passed when the last session ended.
3. Tell me in a few lines where the game stands, and what you would do first.

While you work:
- Keep everything in Dutch and in English, in simple words, and change both at the same time.
- Look at the screens yourself after a change. tools/README.md says how to check every step on every screen, how to make
  the pictures of the guides and the tutorial video, and how to play complete games.
- When something is finished: update CHANGELOG.md, MEMORY.md and TODO.md, commit, and push to main.
- Ask me first before you use something that costs money, such as the Mac computers of GitHub.
- There is a private trial page: https://claude.ai/artifact/Qh872i9dNa1UohsWPEcy5z
  Build it with `npm run trial`, and update that same page instead of making a new one.

What I want to do now: ...
```

Some examples for the last line:

- *Help me to put the game online with my Cloudflare account, step by step.*
- *I played the game with 25 people. These are my notes: … Change the game where it did not work.*
- *Check whether the facts about GOPACS are still right, and tell me what has changed.*
