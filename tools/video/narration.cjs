/**
 * Everything that the tutorial video says and shows, in both languages. Every line is one caption on the screen, and the
 * voice says the same. Change a text here and make the video again (see make.cjs).
 *
 * Keep it in step with the guides and docs/DESIGN.md: short sentences, everyday words, *je*, and the fixed words
 * (game master, control screen, big screen, call / spelleider, regiescherm, groot scherm, afroep).
 *
 * The video may be shown to players before a game. So it never says, and never shows, the second goal of level 2.
 *
 * The voice reads the caption. Where it reads a word wrongly, `say` below spells it for the voice only; [[…]] is how it
 * should sound, in the notation of espeak-ng. `say` on a line replaces the whole sentence for the voice.
 */

/** A word that is spelled out in sounds. Punctuation right after it goes inside, or the voice loses its pause. */
function sound(word, sounds) {
  return [new RegExp(`${word.source}([.,:;?!]?)`, 'g'), `[[ ${sounds}$1 ]]`];
}

/** How words are spelled for the voice. Captions stay as they are. In this order. */
const say = {
  en: [
    [/GOPACS/g, 'Go-packs'],
    [/Kadijk/g, 'Kah-dyke'],
    [/Hemweg/g, 'Hemveg'],
    [/QR/g, 'Q.R.'],
    [/06:52/g, 'six fifty-two'],
    [/12:00/g, 'twelve noon'],
    [/20:00/g, 'eight in the evening'],
    [/\bMW\b/g, 'megawatts'],
  ],
  nl: [
    [/06:52 uur/g, 'acht minuten voor zeven'],
    [/12:00 uur/g, 'twaalf uur'],
    [/20:00 uur/g, 'acht uur \u2019s avonds'],
    sound(/day-aheadmarkt/, 'dˈeːəhˌɛtmɑrkt'),
    sound(/day-ahead/, 'dˈeːəhˈɛt'),
    sound(/[Ii]ntraday/, 'ˈɪntraːdˌeː'),
    sound(/regiescherm/, 'reːʒˈisxˌɛrm'),
    sound(/beamer/, 'bˈiːmər'),
    sound(/\bapp\b/, 'ˈɛp'),
    sound(/account/, 'əkˈɑʊnt'),
    sound(/\b[Ll]evel\b/, 'lˈɛvəl'),
    [/\bMW\b/g, 'megawatt'],
  ],
};

/** The voices, for piper. Both may be used freely: public domain and CC0. `length`: how long sounds last; below 1 is faster. */
const voices = { en: { name: 'en_GB-cori-high', length: 1.03 }, nl: { name: 'nl_NL-pim-medium', length: 0.87 } };

/** Words on the stage itself: the labels, the title cards and what covers a part of a phone. */
const stage = {
  brand: { en: 'Hold the line · how to play', nl: 'Blijf aan de lijn · zo speel je het' },
  phone: { en: 'Your phone', nl: 'Je telefoon' },
  wall: { en: 'Big screen', nl: 'Groot scherm' },
  control: { en: 'Control screen', nl: 'Regiescherm' },
  covered: { en: 'You find this out in the game', nl: 'Dit ontdek je in het spel' },
  chapter: { en: 'Chapter', nl: 'Hoofdstuk' },
};

/** The chapters, with what their title cards say. */
const chapters = {
  intro: { title: { en: 'Hold the line', nl: 'Blijf aan de lijn' }, sub: { en: 'How to play, step by step', nl: 'Zo speel je het, stap voor stap' } },
  three: { n: 1, title: { en: 'The game and the three screens', nl: 'Het spel en de drie schermen' } },
  join: { n: 2, title: { en: 'Joining, and the basics', nl: 'Meedoen, en de basis' } },
  ahead: { n: 3, title: { en: 'Level 1: the day before', nl: 'Level 1: de dag ervoor' } },
  intra: { n: 4, title: { en: 'Level 2: the day itself', nl: 'Level 2: de dag zelf' } },
  lead: { n: 5, title: { en: 'Leading a game', nl: 'Een spel leiden' } },
  end: { title: { en: 'Have fun, and hold the line!', nl: 'Veel plezier, en blijf aan de lijn!' }, sub: { en: 'More in the guides for players and for the game master', nl: 'Meer in de handleidingen voor spelers en voor de spelleider' } },
};

/** The sentences, in the order of the video. */
const lines = {
  // ------------------------------------------------------------ start
  hello: { en: 'This is Hold the line, a game about GOPACS.', nl: 'Dit is Blijf aan de lijn, een spel over GOPACS.' },
  steps: { en: 'We go step by step, from simple to more complex.', nl: 'Stap voor stap, van eenvoudig naar lastiger.' },

  // said over the title card of each chapter
  ch1: { en: 'One: the game, and the three screens.', nl: 'Eén: het spel en de drie schermen.' },
  ch2: { en: 'Two: joining, and the basics.', nl: 'Twee: meedoen, en de basis.' },
  ch3: { en: 'Three: level 1, the day before.', nl: 'Drie: level 1, de dag ervoor.' },
  ch4: { en: 'Four: level 2, the day itself.', nl: 'Vier: level 2, de dag zelf.' },
  ch5: { en: 'Five: leading a game.', nl: 'Vijf: een spel leiden.' },

  // ------------------------------------------------------------ 1. the game and the three screens
  grid: { en: 'The game is about traffic jams on the power grid.', nl: 'Het spel gaat over files op het stroomnet.' },
  kadijk: { en: 'One cable to Kadijk, in Amsterdam, cannot carry all that people want to use.', nl: 'Eén kabel naar Kadijk, in Amsterdam, kan niet alles aan wat mensen willen verbruiken.' },
  gopacs: { en: 'With GOPACS, grid operators solve this, together with companies.', nl: 'Met GOPACS lossen netbeheerders dat op, samen met bedrijven.' },
  three: { en: 'You play it with the whole room, on three kinds of screens.', nl: 'Je speelt het met de hele zaal, op drie soorten schermen.' },
  wall: { en: 'The big screen is for everybody. It tells the story.', nl: 'Het grote scherm is voor iedereen. Daar zie je het verhaal.' },
  phone: { en: 'Your phone is yours. You play on it.', nl: 'Je telefoon is van jou. Daarop speel je.' },
  control: { en: 'The control screen is for the game master, who leads the game.', nl: 'Het regiescherm is voor de spelleider, die het spel leidt.' },

  // ------------------------------------------------------------ 2. joining, and the basics
  scan: { en: 'Scan the QR code on the big screen with your phone.', nl: 'Scan de QR-code op het grote scherm met je telefoon.' },
  code: { en: 'Or go to the address below it, and type the code.', nl: 'Of ga naar het adres eronder, en typ de code.' },
  name: { en: 'Type your first name, and tap Join. No app, no account.', nl: 'Typ je voornaam en tik op Doe mee. Geen app en geen account.' },
  appear: { en: 'Your name appears on the big screen.', nl: 'Je naam verschijnt op het grote scherm.' },
  ring: { en: 'Your phone rings once, as a test. Tap Accept.', nl: 'Je telefoon gaat één keer over, als test. Tik op Accepteer.' },
  practise: { en: 'Practise the button. Hold it, and your name lights up.', nl: 'Oefen de knop. Houd hem vast, en je naam licht op.' },
  starts: { en: 'When everybody is in, the game master starts.', nl: 'Is iedereen binnen? Dan start de spelleider.' },
  together: { en: 'First, everybody plays together. Hold the button to switch an oven off.', nl: 'Eerst speelt iedereen samen. Houd de knop vast om een oven uit te zetten.' },
  load: { en: 'Keep holding: the load on the cable goes down.', nl: 'Blijf vasthouden: de belasting van de kabel daalt.' },
  cut: {
    en: 'Everybody lets go, and the lights go out. There was enough power, but the cable could not carry it.',
    nl: 'Iedereen laat los, en het licht gaat uit. Er was genoeg stroom, maar de kabel kon het niet aan.',
  },
  you: { en: 'From now on you are a go-between, with two customers.', nl: 'Vanaf nu ben je tussenpersoon, met twee klanten.' },
  places: {
    en: 'One is in Kadijk, where the cable is full. The other is in Hemweg, across town.',
    nl: 'De ene zit in Kadijk, waar de kabel vol zit. De andere in Hemweg, aan de andere kant van de stad.',
  },
  shift: { en: 'Each can use less or more power for a while. That costs money, and you see how much.', nl: 'Allebei kunnen ze even minder of meer verbruiken. Dat kost geld, en je ziet hoeveel.' },

  // ------------------------------------------------------------ 3. level 1
  goal1: { en: 'Level 1 is the day before: day-ahead. Your goal: keep the cable under its limit.', nl: 'Level 1 is de dag ervoor: day-ahead. Je doel: de kabel onder de limiet houden.' },
  which: { en: 'First: which button helps Kadijk? Try one. Only you see what it does.', nl: 'Eerst: welke knop helpt Kadijk? Probeer er een. Alleen jij ziet wat die doet.' },
  wrong: { en: 'Not that one? Then try another.', nl: 'Helpt die niet? Probeer dan een andere knop.' },
  right: { en: 'Yes: less, in Kadijk.', nl: 'Ja: minder, in Kadijk.' },
  auction: { en: 'Next, the grid operator asks for help, in an auction.', nl: 'Dan vraagt de netbeheerder om hulp, in een veiling.' },
  promise: { en: 'You do not sell electricity. You sell a promise: if you call me, I will use less.', nl: 'Je verkoopt geen stroom, maar een belofte: als jullie bellen, verbruik ik minder.' },
  price: { en: 'Your price is your customer’s costs, plus your profit. Move the slider.', nl: 'Je prijs is de kosten van je klant, plus jouw winst. Schuif de knop.' },
  trade: { en: 'A low price wins a contract more easily. A high price earns more.', nl: 'Met een lage prijs win je sneller een contract. Met een hoge prijs verdien je meer.' },
  sign: { en: 'Then hold the button to sign. A signed bid is final.', nl: 'Houd daarna de knop vast om te tekenen. Getekend is getekend.' },
  question: { en: 'Now and then your phone asks a question. Always choose: a wrong answer still counts a little.', nl: 'Soms stelt je telefoon een vraag. Kies altijd: ook een fout antwoord telt een beetje.' },
  won: { en: 'Did you win a contract? The cheapest contracts are called first.', nl: 'Heb je een contract? De goedkoopste worden het eerst afgeroepen.' },
  calls: { en: 'The day before, at 06:52, the grid operator calls. Tap Accept.', nl: 'De dag ervoor om 06:52 uur belt de netbeheerder. Tik op Accepteer.' },
  called: { en: 'That is a call. With a contract, you cannot refuse.', nl: 'Dat is een afroep. Met een contract kun je niet weigeren.' },
  yourhour: { en: 'You deliver at 20:00. An hour takes just four seconds, so keep your thumb ready.', nl: 'Om 20:00 uur lever je. Een uur duurt maar vier seconden, dus houd je duim klaar.' },
  holdnow: { en: 'When your hour begins, hold the button, and keep holding.', nl: 'Begint jouw uur, houd dan de knop vast, en houd vol.' },
  meter: { en: 'The meter has the last word. Only what you really delivered is paid.', nl: 'De meter heeft het laatste woord. Alleen wat je echt hebt geleverd, wordt betaald.' },
  held: { en: 'Together you held the line. The lights stay on.', nl: 'Samen hielden jullie de lijn. Het licht blijft aan.' },
  score: { en: 'After a level you see your score, and the room earns up to three stars.', nl: 'Na een level zie je je score, en de zaal verdient tot drie sterren.' },
  more: { en: 'A longer game has more rounds, such as a sunny Sunday.', nl: 'Een langer spel heeft meer rondes, zoals een zonnige zondag.' },

  // ------------------------------------------------------------ 4. level 2
  closes: { en: 'At 12:00 on the day before, the day-ahead market closes.', nl: 'De dag ervoor om 12:00 uur sluit de day-aheadmarkt.' },
  intraday: { en: 'Level 2 is the day itself: intraday.', nl: 'Level 2 is de dag zelf: intraday.' },
  surprise: { en: 'Then something unexpected happens: sea eagles fly over, and wind turbines stop.', nl: 'Dan gebeurt er iets onverwachts: zeearenden vliegen over, en windmolens staan stil.' },
  vote: { en: 'The cable gets too full again. First the room votes on a question, and talks about it.', nl: 'De kabel raakt weer te vol. Eerst stemt de zaal over een vraag, en praat erover.' },
  order: { en: 'Then you place an order. Choose a customer, and less or more.', nl: 'Dan plaats je een order. Kies een klant, en minder of meer.' },
  sell: { en: 'With less, you sell power back. With more, you buy extra power.', nl: 'Met minder verkoop je stroom terug. Met meer koop je extra stroom.' },
  setprice: { en: 'Set your price, and tap Place order. You may change it until time is up.', nl: 'Kies je prijs en tik op Plaats order. Wijzigen mag tot de tijd om is.' },
  covered: { en: 'Some lines are covered here. You find those out in the game.', nl: 'Een paar regels zijn hier afgedekt. Die ontdek je in het spel.' },
  used: { en: 'Is your order used? Then you deliver, together with a partner.', nl: 'Wordt je order gebruikt? Dan lever je, samen met een partner.' },
  partner: { en: 'Look for your partner: the name is on your phone.', nl: 'Zoek je partner: de naam staat op je telefoon.' },
  both: { en: 'Then you both hold the button in the same hour.', nl: 'Daarna houden jullie in hetzelfde uur allebei de knop vast.' },
  solved: { en: 'If you both hold, the problem is solved, and you both earn.', nl: 'Houden jullie allebei vol, dan is het probleem opgelost, en verdienen jullie allebei.' },
  findout: { en: 'There is more to level 2 than this. You find it out by voting.', nl: 'In level 2 speelt meer dan dit. Dat ontdek je door te stemmen.' },

  // ------------------------------------------------------------ 5. leading a game
  master: { en: 'Do you lead the game? Then you are the game master.', nl: 'Leid jij het spel? Dan ben jij de spelleider.' },
  secret: { en: 'This is your control screen. It shows the right answers, so keep it off the projector.', nl: 'Dit is jouw regiescherm. De goede antwoorden staan erop, dus zet het niet op de beamer.' },
  openbig: { en: 'Open the big screen, drag it to the projector, and click on it once.', nl: 'Open het grote scherm, sleep het naar de beamer en klik er één keer op.' },
  time: { en: 'Choose how much time you have: 35, 45 or 60 minutes.', nl: 'Kies hoeveel tijd je hebt: 35, 45 of 60 minuten.' },
  start: { en: 'Is everybody in? Press Start, and press once more.', nl: 'Is iedereen binnen? Druk op Start, en nog een keer.' },
  card: { en: 'At every step, your card says what you can say, and what the room sees.', nl: 'Bij elke stap staat op je kaart wat je kunt zeggen, en wat de zaal ziet.' },
  card2: { en: 'It also says what to watch out for, and how to answer questions.', nl: 'Ook staat erop waar je op let, en wat je op vragen antwoordt.' },
  next: { en: 'Press Next to go on, or press the space bar.', nl: 'Druk op Verder om door te gaan, of op de spatiebalk.' },
  busy: { en: 'Is somebody still busy? Then Next asks you to press once more.', nl: 'Is iemand nog bezig? Dan vraagt Verder om nog een keer te drukken.' },
  clock: { en: 'Some steps have a clock. Need more time? Press plus 20 seconds.', nl: 'Sommige stappen hebben een klok. Meer tijd nodig? Druk op plus 20 seconden.' },
  pause: { en: 'The P key pauses the clock. Press it again to go on.', nl: 'Met de P-toets zet je de klok stil. Druk nog eens om door te gaan.' },
  rest: { en: 'Time for a break? The big screen shows it, and the clock stands still.', nl: 'Even pauze? Het grote scherm laat het zien, en de klok staat stil.' },
  again: { en: 'Want to show an earlier step once more? Open the run sheet.', nl: 'Wil je een eerdere stap nog eens laten zien? Open het draaiboek.' },
  back: { en: 'The phones stay where they are. Press Back to the game to go on.', nl: 'De telefoons blijven waar ze zijn. Druk op Terug naar het spel.' },
  auto: { en: 'By hand or automatic: you can switch at any moment.', nl: 'Met de hand of automatisch: je kunt altijd wisselen.' },
  waits: { en: 'On automatic, the talk at the end still waits for you.', nl: 'Ook op automatisch wacht het gesprek aan het eind op jou.' },

  // ------------------------------------------------------------ the end
  bye: { en: 'That is all. Have fun, and hold the line!', nl: 'Meer is het niet. Veel plezier, en blijf aan de lijn!' },
};

module.exports = { say, voices, stage, chapters, lines };
