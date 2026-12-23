import { formats } from '../text/format';
import type { Cues } from './cues';

const { eur, num } = formats('nl');
const mw = (x: number) => `${num(x)}\u00a0MW`;

export const cuesNl: Cues = {
  // ------------------------------------------------------------ start
  'lobby/open': {
    name: 'Iedereen doet mee',
    say: 'Scan de code en typ je voornaam. De computer speelt de bedrijven die nog ontbreken.',
    watch: 'Een telefoon die geen verbinding krijgt: vraag een buur om te helpen, of laat twee mensen samen op één telefoon spelen.',
  },
  'warmup/story': {
    name: '18:00 uur, iedereen kookt',
    say: 'Kadijk is een wijk in Amsterdam, en één kabel brengt daar de stroom. Het is 18:00 uur op een winteravond, en iedereen gaat koken.',
    watch: 'Duimen klaar: in de volgende stap houden ze een knop vast.',
  },
  'warmup/cook': {
    name: 'Samen de knop vasthouden',
    say: 'Elke duim zet één oven uit. Kom samen onder de streep, en blijf vasthouden!',
    watch: 'Onder de streep? Laat ze er even van genieten en ga dan verder.',
  },
  'warmup/letgo': {
    name: 'Allemaal loslaten',
    say: 'En nu allemaal tegelijk: laat los!',
    watch: 'De stroomstoring komt na een paar seconden vanzelf.',
  },
  'warmup/dark': {
    name: 'Stroom weg',
    say: 'Er was genoeg stroom in het land. Maar deze ene kabel kon het niet aan. Dat heet netcongestie, en dat gaan jullie voorkomen.',
    watch: 'Laat de stilte even haar werk doen voordat je praat.',
  },
  'meet/show': {
    name: 'Jouw twee klanten',
    say: 'Jullie zitten er als tussenpersoon tussen. Je hebt twee klanten: één in Kadijk, en één in Hemweg, aan de andere kant van de stad. Lees wat ze kunnen, en wat dat kost.',
    watch: 'Wacht tot de meeste mensen weer opkijken. Vraag dan aan twee mensen welke klanten ze hebben.',
    asks: [
      { q: 'Wat is een MW?', a: 'Hoeveel stroom je op één moment verbruikt. Eén MW een uur lang is één MWh.' },
      { q: 'Bestaat dit beroep echt?', a: 'Ja: congestie service provider, afgekort CSP.' },
    ],
  },

  // ------------------------------------------------------------ level 1
  'level:ahead/show': {
    name: 'Level 1: doel en acties',
    say: 'Level 1 is de dag ervoor. Jullie doel: houd de kabel naar Kadijk onder de limiet. Je verkoopt een belofte, en word je afgeroepen, dan lever je.',
    watch: 'Lees de drie acties hardop voor. Dezelfde kaart blijft op de telefoons staan, onder ‘Doel’.',
  },
  'who:winter/open': {
    name: 'Welke knop helpt?',
    say: 'Vanavond wil Kadijk meer stroom dan de kabel aankan. Je hebt vier knoppen. Welke helpt? Probeer het maar.',
    watch: 'Ze mogen er meer dan één proberen. Alleen de eerste tik telt voor het percentage dat straks komt.',
    dont: 'Zeg niet welke knop de goede is.',
  },
  'who:winter/shown': {
    name: 'Antwoord: MINDER, in Kadijk',
    say: 'MINDER, in Kadijk. Hemweg heeft een eigen kabel, dus wat daar gebeurt, helpt hier niet.',
    watch: 'Zeg het nog een keer: één plek zit vol, niet het hele land.',
  },
  'auction:winter/request': {
    name: 'De flexvraag',
    say: (f) => `De netbeheerder vraagt ${mw(f.request)} minder in Kadijk, op winteravonden, minstens een uur per afroep. Je verkoopt geen stroom. Je verkoopt een belofte: ‘Als jullie bellen, verbruik ik minder.’`,
    watch: 'Lees ook ‘minstens een uur per afroep’ voor. De vraag na de veiling gaat daarover.',
    dont: 'Noem dit geen dagelijkse veiling. Hij is één keer, maanden van tevoren, voor een contract van jaren.',
  },
  'auction:winter/open': {
    name: 'De veiling: teken een bod',
    say: 'Tel je winst op bij je kosten. De laagste prijzen gaan voor. Houd de knop vast om te tekenen, en getekend is getekend.',
    watch: 'Wees nu stil. Zijn er tegen het einde nog veel mensen bezig? Geef er 20 seconden bij.',
    asks: [
      { q: 'Hoe laag moet ik gaan?', a: 'Dat vertelt de markt je straks.' },
      { q: 'Wat als ik niets doe?', a: 'Dan heb je geen bod. Maar een prijs die je hebt verschoven telt wel, ook zonder te tekenen.' },
    ],
  },
  'question:cheapest/open': {
    name: 'Vraag: wint de goedkoopste?',
    say: (f) => `Het laagste bod is maar ${eur(f.decoyPrice)}, van een snellaadstation. Wint het een contract? Kies voor jezelf.`,
    dont: 'Wijs niet op ‘minstens een uur per afroep’ voordat ze hebben gestemd.',
  },
  'question:cheapest/shown': {
    name: 'Antwoord: niet op prijs alleen',
    say: (f) => `Dat station kan maar ${num(f.decoyHours * 60)} minuten stoppen, en de netbeheerder heeft een uur nodig. Eerst: past het? Pas daarna: wat kost het?`,
  },
  'award:winter/show': {
    name: 'Wie krijgt een contract?',
    say: 'De goedkoopste biedingen die passen, krijgen een contract: een capaciteitssturingscontract, afgekort CSC.',
    watch: 'Vraag wie er een contract heeft. Handen omhoog.',
    asks: [
      { q: 'Waarom ik niet?', a: 'Je prijs lag boven de laatste die nog nodig was. In level 2 kan iedereen weer meedoen.' },
      { q: 'Gaat het echt zo snel?', a: 'Nee. Na een echt bod hoor je binnen 14 dagen iets, en hoe de biedingen worden gewogen, is niet openbaar.' },
      { q: 'Is dit de prijs van stroom?', a: 'Nee. Het is alleen de prijs van de belofte.' },
    ],
  },
  'call:evening/ring': {
    name: '06:52 uur, telefoons gaan',
    say: 'Het is 06:52 uur, de dag ervoor. Wiens telefoon gaat er? Neem op!',
    watch: 'Laat het rinkelen. Na een paar seconden gaat het spel vanzelf verder.',
  },
  'call:evening/shown': {
    name: 'Wie is afgeroepen',
    say: 'Zij hebben iets beloofd, en nu worden ze afgeroepen: morgen om 20:00 uur verbruiken ze minder. Niemand hoefde een nieuw bod te doen.',
    watch: 'Wie is er afgeroepen? Handen omhoog. De goedkoopste contracten gaan voor.',
    dont: 'Leg de day-aheadmarkt nog niet uit. De volgende vraag gaat daarover.',
    asks: [{ q: 'Mag ik weigeren?', a: 'Nee. Met een contract kun je alleen accepteren.' }],
  },
  'question:early/open': {
    name: 'Vraag: moet iemand anders meer verbruiken?',
    say: (f) => (f.call === 0
      ? `Het is nog steeds 06:52 uur. Stel: Kadijk verbruikt morgen ${mw(f.need)} minder. Moet iemand ergens anders dan ${mw(f.need)} meer verbruiken?`
      : `Het is nog steeds 06:52 uur. Morgen verbruikt Kadijk ${mw(f.call)} minder. Moet iemand ergens anders ${mw(f.call)} meer verbruiken?`),
    dont: 'Zeg niet dat deze vraag terugkomt in level 2.',
  },
  'question:early/shown': {
    name: 'Antwoord: nee, de markt is nog open',
    say: 'Nee. De day-aheadmarkt is open tot 12:00 uur. Wie is afgeroepen, koopt gewoon minder in, en de markt regelt de rest.',
    watch: 'Onthoud het percentage: in level 2 kun je het gebruiken.',
  },
  'hold:evening/ready': {
    name: 'Duimen klaar',
    say: 'Wie is er afgeroepen? Handen omhoog. Jullie houden de kabel onder de streep: houd de knop vast tijdens je uur, vier seconden lang. De anderen zeggen op hun telefoon of het gaat lukken.',
    watch: 'Eerst komt er een stil uur, 19:00: dan houdt niemand vast. Na Verder loopt het aftellen, en niets houdt het tegen.',
  },
  'hold:evening/run': {
    name: 'Leveren',
    say: 'Wacht… en houd vast! Hou vol!',
    watch: 'Tel de kwartieren hardop mee met de zaal.',
  },
  'result:evening/show': {
    name: 'De meter',
    say: 'De meter heeft het laatste woord, elk kwartier. Alleen wat is gemeten, wordt betaald.',
    watch: 'Niet gehouden? Eén bedrijf dat loslaat, is genoeg. Ga niet zoeken wie het was.',
    asks: [{ q: 'Wat als een echt bedrijf niet levert?', a: 'Dan krijgt het voor die tijd niet betaald, en het kan geld kosten. En de netbeheerder moet een andere oplossing zoeken.' }],
  },
  'call:tennet/tennet': {
    name: '23:41 uur, TenneT belt',
    say: 'Een andere dag. Het is 23:41 uur, twee dagen ervoor. TenneT beheert het landelijke hoogspanningsnet, en dat zit ook vol. TenneT mag jouw contract ook gebruiken.',
    watch: 'Er gaan weer telefoons. Ze nemen op, en het spel gaat vanzelf verder.',
  },
  'call:tennet/ring': {
    name: '06:52 uur, je eigen netbeheerder belt',
    say: 'En nu is het 06:52 uur, de dag ervoor. Je eigen netbeheerder belt ook, voor dezelfde dag.',
  },
  'call:tennet/shown': {
    name: 'Twee berichten',
    say: 'Twee berichten voor één dag. Lees ze goed: wat moet je leveren?',
    dont: 'Zeg niet welk bericht telt. Dat is de volgende vraag.',
  },
  'question:latest/open': {
    name: 'Vraag: welk bericht telt?',
    say: 'TenneT zei 18:00 uur. Je eigen netbeheerder zei 18:00 en 20:00 uur. Wat lever je?',
  },
  'question:latest/shown': {
    name: 'Antwoord: het laatste',
    say: 'Accepteer ze allebei, volg het laatste. In dat bericht staat alles al.',
    asks: [{ q: 'Sinds wanneer mag TenneT dit?', a: 'Sinds 1 november 2026.' }],
  },
  'hold:tennet/ready': {
    name: 'Duimen klaar',
    say: 'Dezelfde bedrijven, maar nu twee uren: 18:00 uur voor TenneT en 20:00 uur voor Kadijk. Om 19:00 uur houdt niemand vast.',
    watch: 'Kijk op je telefoon: welke uren zijn van jou? Na Verder houdt niets het aftellen tegen.',
  },
  'hold:tennet/run': {
    name: 'Leveren',
    say: 'Houd vast… laat los… en weer vast!',
    watch: 'Tel mee en roep de uren om: 18:00, 19:00, 20:00.',
  },
  'result:tennet/show': {
    name: 'De meter',
    say: 'Om 18:00 uur hielpen jullie het hele land, om 20:00 uur je eigen wijk. Eén contract, twee netbeheerders.',
  },
  'story:summer/show': {
    name: 'Zomer: te veel zon',
    say: 'Nu is het zomer, een zonnige zondag. De kantoren zijn leeg en de daken liggen vol zonnepanelen. Kadijk maakt meer stroom dan de kabel kan afvoeren.',
    watch: 'Wijs erop: dezelfde kabel, de andere richting.',
  },
  'auction:summer/request': {
    name: 'Een nieuwe flexvraag, nu voor MEER',
    say: (f) => `In het voorjaar kwam er een nieuwe flexvraag: ${mw(f.request)} meer van het net, op zonnige dagen. De wintercontracten beloofden minder, dus die helpen hier niet.`,
    dont: 'Zeg niet welke van de vier knoppen dat is.',
  },
  'auction:summer/open': {
    name: 'De tweede veiling',
    say: 'Welke klant helpt nu? Kies, noem je prijs en teken. Kijk nog eens naar de kosten: in de zomer zijn die anders.',
    watch: 'Veel mensen drukken eerst op de winterknop. Hun telefoon vertelt waarom die niet helpt.',
  },
  'award:summer/show': {
    name: 'Wie krijgt een contract?',
    say: 'Zelfde kabel, omgekeerd probleem. Dus nu gaat het contract naar bedrijven die meer kunnen verbruiken als de zon schijnt.',
  },
  'call:sunday/ring': {
    name: '06:52 uur, telefoons gaan',
    say: 'Zaterdag, 06:52 uur. Morgen wordt het heel zonnig. Wiens telefoon gaat er?',
    watch: 'Ze nemen op, en het spel gaat vanzelf verder.',
  },
  'call:sunday/shown': {
    name: 'Wie is afgeroepen',
    say: 'Morgen om 13:00 uur verbruiken zij meer: accu’s opladen, alvast koelen, het zwembad verwarmen.',
  },
  'hold:sunday/ready': {
    name: 'Duimen klaar',
    say: 'De knop vasthouden betekent nu: meer verbruiken. Eerst een stil uur, 12:00. Dan jullie uur, 13:00.',
    watch: 'Na Verder loopt het aftellen, en niets houdt het tegen.',
  },
  'hold:sunday/run': {
    name: 'Leveren',
    say: 'Wacht… en houd vast!',
    watch: 'Tel de kwartieren hardop mee met de zaal.',
  },
  'result:sunday/show': {
    name: 'De meter',
    say: 'Op het goede moment meer verbruiken ontlast de kabel ook.',
  },
  'done:ahead/show': {
    name: 'Level 1: het resultaat',
    say: 'Level 1 zit erop. Onthoud dit: in de veiling verkoop je een belofte, geen stroom. De afroep komt vóór 07:00 uur, de dag ervoor.',
    watch: 'Ontbreekt er een ster? Op het scherm staat waarom. Dit is het beste moment voor een pauze.',
    asks: [{ q: 'Dus dit is de day-aheadveiling?', a: 'Nee. Op de day-aheadveiling gaat stroom over de toonbank, elke dag om 12:00 uur. Je hoort hem zo meteen dichtgaan.' }],
  },

  // ------------------------------------------------------------ level 2
  'gate/show': {
    name: '12:00 uur, de markt sluit',
    say: 'Een andere winterdag. Het is 12:00 uur, de dag ervoor. De day-aheadmarkt sluit: iedereen heeft stroom voor morgen gekocht of verkocht.',
    watch: 'Blijf na de klap even stil. Dat geluid is de grens tussen de twee levels.',
    dont: 'Zeg nog niet wat er nu anders wordt. De zaal ontdekt dat zo zelf.',
  },
  'surprise:eagles/show': {
    name: '16:00 uur, zeearenden',
    say: (f) => `De dag zelf, 16:00 uur. Beschermde zeearenden vliegen over, dus om 19:00 uur staan de windmolens stil. Dat zet ${mw(f.need)} te veel op de kabel.`,
    asks: [
      { q: 'Waarom roepen we de contracten niet af?', a: 'Te laat. Een gewone afroep moet er uiterlijk om 07:00 uur op de dag ervoor zijn.' },
      { q: 'Gebeurt dit echt?', a: 'Windmolens worden soms stilgezet voor vogels, ja. GOPACS gebruikt dit verhaal in zijn eigen workshop.' },
    ],
  },
  'debate:late/open': {
    name: 'Stem: moet iemand anders meer verbruiken?',
    say: (f) => `Kadijk moet ${mw(f.need)} minder verbruiken. Moet iemand ergens anders ${mw(f.need)} meer verbruiken? Stem voor jezelf, en praat nog niet.`,
    watch: 'Jij ziet het goede antwoord al. Houd je gezicht in de plooi.',
    dont: 'Gebruik het woord ‘balans’ niet.',
  },
  'debate:late/talk': {
    name: 'Overtuig je buur',
    say: 'De zaal is verdeeld. Zoek iemand die anders heeft gestemd, en overtuig elkaar.',
    watch: 'Loop rond. Vraag halverwege hardop: ‘Wat ging er om 12:00 uur dicht?’ Zoek iemand die het goed uitlegt.',
  },
  'debate:late/again': {
    name: 'Stem opnieuw',
    say: 'Stem nog een keer. Van mening veranderen mag.',
  },
  'debate:late/shown': {
    name: 'Antwoord: ja, MW voor MW',
    say: 'Om 06:52 uur was de markt nog open, en die vond de balans. Om 16:00 uur heeft iedereen al gekocht en verkocht. Wat je hier weghaalt, moet er ergens anders bij.',
    watch: 'Vraag eerst: wie is van mening veranderd, en waarom? Geef ze de tijd voordat je het zelf uitlegt.',
  },
  'level:intra/show': {
    name: 'Level 2: doel en acties',
    say: 'Level 2 is de dag zelf, en nu hebben jullie twee doelen: ontlast de kabel, en houd het land in balans. Dit heet redispatch.',
    watch: 'Lees de drie acties hardop voor. Iedereen kan meedoen, met of zonder contract.',
  },
  'order:eagles/example': {
    name: 'Voorbeeld: twee orders',
    say: 'De bakkerij had haar stroom gekocht voor €150 en verkoopt die terug voor €240. De kas koopt hem voor €80. De netbeheerder betaalt het verschil: €160.',
    asks: [{ q: 'Wat verkoop ik dan? Ik verbruik alleen stroom.', a: 'Je had die stroom al gekocht. Minder verbruiken is terugverkopen.' }],
  },
  'order:eagles/open': {
    name: 'Orders plaatsen',
    say: (f) => `Twee dingen op hetzelfde moment: ${mw(f.need)} minder in Kadijk, en ${mw(f.need)} meer ergens anders. Kies één klant en noem je prijs. Wijzigen mag tot de tijd om is.`,
    watch: 'Is er één kant te kort? Zeg welke. Geef er 20 seconden bij als dat helpt, maar één keer.',
    asks: [{ q: 'Waarom zou ik betalen om te helpen?', a: 'Je krijgt er extra stroom voor, en die kost minder dan normaal.' }],
  },
  'match:eagles/inside': {
    name: 'Stap 1: verkopers in Kadijk',
    say: 'Eerst de goedkoopste verkopers in Kadijk. Kijk naar de kabel. En kijk nu naar de weegschaal: het land is uit balans.',
  },
  'match:eagles/both': {
    name: 'Stap 2: kopers ergens anders',
    say: 'Nu de beste kopers ergens anders, met evenveel MW. De weegschaal is weer recht.',
    asks: [{ q: 'Waarom is mijn order niet gebruikt?', a: 'Je was te hebberig, of er waren te weinig orders aan de andere kant. Je telefoon zegt welke van de twee.' }],
  },
  'question:spread/open': {
    name: 'Vraag: wat betaalt de netbeheerder?',
    say: 'Kijk naar de twee bedragen. Wat betaalt de netbeheerder uiteindelijk?',
  },
  'question:spread/shown': {
    name: 'Antwoord: het verschil',
    say: (f) => (f.buys >= 0
      ? `${f.supposed ? 'Stel: de' : 'De'} verkopers krijgen ${eur(f.sells)}, de kopers betalen ${eur(f.buys)}. De netbeheerder betaalt het verschil. Dat heet de spread.`
      : `De verkopers krijgen ${eur(f.sells)}, en deze keer krijgen de kopers ook ${eur(-f.buys)}. De netbeheerder betaalt allebei.`),
  },
  'hold:eagles/ready': {
    name: 'Zoek je partner',
    say: 'Zoek de naam op je telefoon, en zwaai. Jullie leveren op hetzelfde moment: 19:00 uur.',
    watch: 'Ze kunnen gewoon blijven zitten. Partner niet gevonden? Houd gewoon de knop vast.',
  },
  'hold:eagles/run': {
    name: 'Leveren',
    say: 'Houd vast! Beide kanten, samen!',
    watch: 'Kijk naar de weegschaal: laat één kant los, dan raakt het land uit balans.',
  },
  'result:eagles/show': {
    name: 'De meter',
    say: 'Allebei moet het kloppen: de kabel en het land. En kijk eens wat één MWh kostte.',
    watch: 'Vergelijk dat met level 1. Het verschil komt terug aan het einde van dit level.',
  },
  'surprise:frost/show': {
    name: '21:00 uur, kouder dan verwacht',
    say: (f) => `Het is 21:00 uur, de avond ervoor. Morgen wordt het kouder dan verwacht. Om 19:00 uur zet dat ${mw(f.need)} te veel op de kabel.`,
  },
  'order:frost/open': {
    name: 'Orders plaatsen',
    say: 'Jullie weten nu hoe het werkt. Kijk naar beide kolommen: waar ben jij nodig?',
    watch: 'Is er één kant te kort? Zeg welke.',
  },
  'question:noord/open': {
    name: 'Vraag: een order uit Noord?',
    say: 'De beste kooporder komt uit Noord. Maar daar zit de kabel ook vol. Gebruikt GOPACS deze order?',
  },
  'question:noord/shown': {
    name: 'Antwoord: niet uit Noord',
    say: 'Nee. Een oplossing mag ergens anders geen nieuwe file veroorzaken.',
  },
  'match:frost/both': {
    name: 'De combinatie',
    say: 'De goedkoopste verkopers en de beste kopers, met evenveel MW aan beide kanten. De order uit Noord doet niet mee.',
  },
  'hold:frost/ready': {
    name: 'Zoek je partner',
    say: 'Zoek de naam op je telefoon. Jullie leveren samen, om 19:00 uur.',
  },
  'hold:frost/run': {
    name: 'Leveren',
    say: 'Houd vast! Beide kanten, samen!',
  },
  'result:frost/show': {
    name: 'De meter',
    say: 'Was de kabel in orde? Was het land in orde? Allebei telt.',
  },
  'surprise:clouds/show': {
    name: '11:00 uur, de wolken blijven weg',
    say: (f) => `Een zomerdag, 11:00 uur. Meer zon dan verwacht. Om 14:00 uur stuurt Kadijk ${mw(f.need)} meer weg dan de kabel aankan.`,
    dont: 'Zeg niet dat nu alles andersom is. Laat ze dat zelf ontdekken.',
  },
  'order:clouds/open': {
    name: 'Orders plaatsen',
    say: 'Denk na voordat je kiest: wat helpt er nu?',
    watch: 'Nu heeft Kadijk kopers nodig, en zitten de verkopers ergens anders. Veel mensen hebben dat eerst fout.',
  },
  'match:clouds/both': {
    name: 'De combinatie',
    say: 'Nu zitten de kopers in Kadijk en de verkopers ergens anders. Precies andersom, maar hetzelfde idee.',
  },
  'hold:clouds/ready': {
    name: 'Zoek je partner',
    say: 'Zoek de naam op je telefoon. Jullie leveren samen, om 14:00 uur.',
  },
  'hold:clouds/run': {
    name: 'Leveren',
    say: 'Houd vast! Beide kanten, samen!',
  },
  'result:clouds/show': {
    name: 'De meter',
    say: 'Te veel zon, opgelost met accu’s, koeling en de was.',
  },
  'done:intra/show': {
    name: 'Level 2: het resultaat',
    say: 'Level 2 zit erop. Onthoud dit: op de dag zelf hoort bij elke MW hier het omgekeerde ergens anders, en de netbeheerder betaalt het verschil.',
    watch: 'Vergelijk de twee prijzen per MWh. Is de dag zelf duurder? Vraag waarom.',
    asks: [{ q: 'Waarom dan niet alles met contracten?', a: 'Een verwachting klopt nooit helemaal. En een contract kost ook geld als er niets gebeurt.' }],
  },

  // ------------------------------------------------------------ looking back
  'again:place/open': {
    name: 'Dezelfde vraag: wat zit er vol?',
    say: 'Deze vraag kregen jullie voor het spel. Wat zeg je nu?',
  },
  'again:place/shown': {
    name: 'Antwoord: één kabel',
    say: 'Eén kabel zit vol, op één plek. Vergelijk de twee balken: dat hebben jullie geleerd.',
  },
  'again:contract/open': {
    name: 'Dezelfde vraag: wat win je?',
    say: 'Deze kregen jullie ook al. Wat wint een bedrijf in een GOPACS-veiling?',
  },
  'again:contract/shown': {
    name: 'Antwoord: een contract',
    say: 'Een contract, geen verkoop. De afroep komt later, de dag ervoor.',
  },
  'again:opposite/open': {
    name: 'Dezelfde vraag: waarom het omgekeerde?',
    say: 'En de laatste: waarom moet iemand aan de andere kant van de stad op hetzelfde moment meer verbruiken?',
  },
  'again:opposite/shown': {
    name: 'Antwoord: de balans',
    say: 'Iedereen had al gekocht en verkocht. Dus wat hier weggaat, moet er ergens anders weer bij.',
  },
  'explain/ready': {
    name: 'Telefoons weg, maak tweetallen',
    say: 'Leg je telefoon omgekeerd neer en maak tweetallen. Eén legt GOPACS uit, de ander luistert. Daarna wisselen.',
    watch: 'Wacht tot het stil is. Na Verder volgen de beurten elkaar vanzelf op.',
  },
  'explain/first': {
    name: 'Links legt uit',
    say: 'Zit je links, dan begin jij: wat is het probleem, en hoe los je het samen op?',
    watch: 'Loop rond en luister mee.',
  },
  'explain/swap': {
    name: 'Wat is er vergeten?',
    say: 'Luisteraars: tik aan wat je buur is vergeten. Daarna wisselen.',
  },
  'explain/second': {
    name: 'Rechts legt uit',
    say: 'Nu legt degene die rechts zit het uit.',
    watch: 'Loop rond en luister mee.',
  },
  'explain/last': {
    name: 'Wat is er vergeten?',
    say: 'Luisteraars: tik aan wat je buur is vergeten.',
  },
  'explain/shown': {
    name: 'Wat de zaal zei',
    say: 'De kortste balk is wat de meesten zijn vergeten. Wie kan dat stukje uitleggen?',
  },
  'final/room': {
    name: 'Wat deze zaal deed',
    say: 'Dit hebben jullie samen gedaan.',
    watch: 'Praat over vooraf en achteraf: wat heeft deze zaal geleerd?',
  },
  'final/names': {
    name: 'Wie vielen op',
    say: 'Drie manieren om hier goed in te zijn. Applaus!',
    watch: 'Lees de namen voor. Ze staan ook op dit scherm.',
  },
  'debrief/clocks': {
    name: 'Praat: één vraag, twee antwoorden',
    say: 'Waarom kreeg één vraag twee antwoorden?',
    watch: 'Laat twee of drie mensen praten voordat je ons antwoord toont.',
  },
  'debrief/clocks-answer': {
    name: 'Ons antwoord: de markt was open, of dicht',
    say: 'Het hangt van de klok af: vóór 12:00 uur vindt de markt de balans, daarna moet je het zelf doen.',
  },
  'debrief/choice': {
    name: 'Praat: contract of redispatch?',
    say: 'Welke van de twee past bij jouw organisatie, en waarom?',
    watch: 'Hier is geen goed antwoord. Vraag naar redenen.',
  },
  'debrief/money': {
    name: 'Praat: wie betaalde wie?',
    say: 'Wie betaalde wie: bij een contract, en bij redispatch?',
  },
  'debrief/money-answer': {
    name: 'Ons antwoord: volg het geld',
    say: 'Bij een contract is er één die betaalt. Bij redispatch betalen de kopers ook, en legt de netbeheerder het verschil bij.',
  },
  'debrief/auction': {
    name: 'Praat: een collega heeft het mis',
    say: 'Een collega zegt: ‘GOPACS veilt nu de stroom van morgen!’ Wat zeg je dan?',
  },
  'debrief/auction-answer': {
    name: 'Ons antwoord: contracten, voor jaren',
    say: 'GOPACS veilt contracten, geen stroom. De stroom van morgen gaat over de day-aheadmarkt.',
  },
  'debrief/bill': {
    name: 'Praat: wat kostte het?',
    say: 'Wat kostte het, en wie betaalt dat uiteindelijk?',
  },
  'debrief/bill-answer': {
    name: 'Ons antwoord: iedereen betaalt mee',
    say: 'De netbeheerder betaalt eerst. Uiteindelijk zit het in de nettarieven van iedereen.',
  },
  'debrief/left': {
    name: 'Wat dit spel weglaat',
    say: 'De echte wereld is groter dan dit spel. Wat hiervan is voor jou belangrijk?',
  },
  'reality/show': {
    name: 'Dit bestaat echt',
    say: 'Dit zijn echte flexvragen op GOPACS Auctions. Zit er een in jouw regio bij? Bedankt voor het spelen!',
  },
};
