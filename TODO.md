# To do

What is still open, the most important first. Version 0.2.4 is complete, and nothing on this list stops you from rehearsing with it.
To go on in a new session with Claude: [NEXT-SESSION.md](NEXT-SESSION.md) has a text that you can paste.

*In het kort: dit staat er nog open. Het spel is compleet. Zet het online en oefen, probeer echte telefoons en de beamer, speel het met een
echte zaal en meet de tijden, laat iemand van een netbeheerder de teksten lezen, en laat iemand met een schermlezer meedoen. Daarna kan een
volgende sessie het spel aanpassen aan wat je hebt gezien.*

## Needs people

- [ ] **Put it online.** You need an account at Cloudflare; the free plan should do. The steps are in the [README](README.md#option-2-online-with-cloudflare).
  Do you not want everybody who knows the address to open a game? Then set the organiser key, a few lines further on.
- [ ] **Rehearse in the room itself**, with the projector, the sound and the Wi-Fi that you will use. `npm run crowd` fills the game with as many
  players as you expect.
- [ ] **Try real phones**: a few different ones, and above all an iPhone with iOS 26 on Wi-Fi. That is the one with the known
  trouble ([MEMORY.md](MEMORY.md#lessons)). Until now only simulated phones were used.
- [ ] **Play it with a real audience**, and write down:
  - how long the steps really take. All minutes in the guides are estimates;
  - how often the line holds. Simulated players are better at it than people;
  - where people ask *what do I have to do?* That is where a text has to change.
- [ ] **Ask somebody from a grid operator to read the texts**: the guides, *What is real and what is not*, and [docs/DESIGN.md](docs/DESIGN.md).
- [ ] **Let somebody with a screen reader play along** on the phone.
- [ ] **Delete the branch `devices`** on GitHub, in the list of branches. It only holds the scripts of the tests on a Mac, on Windows and on a simulated
  iPhone. Do you want those tests again (see below)? Then keep it until they are done.

## For a next session

- [ ] **Adjust the game to what the rehearsal showed.** The numbers to change:
  - time per step: `TALKING` and `minutesFor` in `src/client/control/plan.ts`, then the minutes in both guides for the game master;
  - how strict the line is: `GOOD_ENOUGH` and `HOLD` in `src/core/engine.ts`. Do people lose most rounds? Make it easier.
- [ ] **Test version 0.2 on a Mac and on a simulated iPhone**, in the real Safari. Only version 0.1 was tested there. The scripts are in the
  earlier commits of the branch `devices`, and they still have to be adapted to version 0.2. They need the Mac computers of GitHub, and a minute there counts
  as ten. So ask first.
- [ ] **Check the facts before the game is used after the winter.** They are those of December 2026. Look above all at: does TenneT take part in
  GOPACS Auctions already, is it still a beta, and did the times of the calls change? `docs/DESIGN.md` names the source of every fact.
- [ ] **Update the trial page** after a change in the game (see [NEXT-SESSION.md](NEXT-SESSION.md)).

## Known, and left as it is

- On a phone of 320 pixels wide, and on a phone that is held sideways, some steps need a little scrolling. The last page needs it on every phone:
  it is there to read.
- In a very small group: was somebody removed who was the only one to answer a question? Then the score of the others can be a few points
  different from what their phones said.
- The simulated players of `npm run crowd` do not come back when the server starts again. Real phones do.
