import { formats } from '../text/format';
import type { Cues } from './cues';

const { eur, num } = formats('en');
const mw = (x: number) => `${num(x)}\u00a0MW`;

export const cuesEn: Cues = {
  // ------------------------------------------------------------ start
  'lobby/open': {
    name: 'Everybody joins',
    say: 'Scan the code and type your first name. The computer plays the companies that are missing.',
    watch: 'A phone that does not connect: ask a neighbour to help, or let two people share one phone.',
    dont: 'Do not discuss the answers to the three questions. They come back at the end.',
  },
  'warmup/story': {
    name: '18:00, everybody cooks',
    say: 'Kadijk is a district of Amsterdam, and one cable brings its electricity. It is 18:00 on a winter evening, and everybody starts to cook.',
    watch: 'Thumbs ready: in the next step they hold a button.',
  },
  'warmup/cook': {
    name: 'Hold the button together',
    say: 'Every thumb switches one oven off. Get below the line together, and keep holding!',
    watch: 'Below the line? Let them enjoy it for a moment, then go on.',
  },
  'warmup/letgo': {
    name: 'Everybody lets go',
    say: 'And now, all at once: let go!',
    watch: 'The power cut comes by itself after a few seconds.',
  },
  'warmup/dark': {
    name: 'Power cut',
    say: 'Did the country run out of electricity just now? … No, there was enough. But this one cable could not carry it. That is grid congestion, and you are going to prevent it.',
    watch: 'Let the silence do its work before you speak.',
  },
  'meet/show': {
    name: 'Your two customers',
    say: 'You are a go-between. You have two customers: one in Kadijk, and one in Hemweg, across town. Read what they can do, and what that costs.',
    watch: 'Wait until most people look up again. Then ask two people which customers they have.',
    asks: [
      { q: 'What is a MW?', a: 'How much power you use at one moment. One MW for one hour is one MWh.' },
      { q: 'Does this job exist?', a: 'Yes: congestion service provider, CSP for short.' },
    ],
  },

  // ------------------------------------------------------------ level 1
  'level:ahead/show': {
    name: 'Level 1: goal and actions',
    say: 'Your goal in level 1: keep the cable to Kadijk under its limit. Months before, you sell a promise. If you are called the day before, you deliver.',
    watch: 'Read the three actions aloud. The same card stays on the phones, under “Goal”.',
  },
  'who:winter/open': {
    name: 'Which button helps?',
    say: 'On a winter evening Kadijk wants more than the cable can carry. You have four buttons. Which one helps? Try it.',
    watch: 'They may try more than one. Only the first tap counts for the percentage that comes next.',
    dont: 'Do not say which button is right.',
  },
  'who:winter/shown': {
    name: 'Answer: LESS, in Kadijk',
    say: 'LESS, in Kadijk. Hemweg has its own cable, so nothing that happens there helps here.',
    watch: 'Say it once more: one place is full, not the whole country.',
  },
  'auction:winter/request': {
    name: 'The flex request',
    say: (f) => `The grid operator asks for ${mw(f.request)} less in Kadijk, on winter evenings, at least one hour per call. You do not sell electricity. You sell a promise: “If you call me, I will use less.”`,
    watch: 'Read this aloud first, also “at least one hour per call”: after Next the clock starts at once.',
    dont: 'Do not call this a daily auction. It is held once, months before, for a contract of years.',
  },
  'auction:winter/open': {
    name: 'The auction: sign a bid',
    say: 'Put your profit on top of your costs. The lowest prices go first. Hold the button to sign, and signed is final.',
    watch: 'Now be quiet. Are many people still busy near the end? Add 20 seconds.',
    asks: [
      { q: 'How low should I go?', a: 'The market will tell you.' },
      { q: 'What if I do nothing?', a: 'Then you have no bid. But a price that you have moved does count, also without signing.' },
    ],
  },
  'question:cheapest/open': {
    name: 'Question: does the cheapest win?',
    say: (f) => `The lowest bid is only ${eur(f.decoyPrice)}, from a fast-charging station. Does it win a contract? Choose for yourself.`,
    dont: 'Do not point at “at least one hour per call” before they have voted.',
  },
  'question:cheapest/shown': {
    name: 'Answer: not on price alone',
    say: (f) => `That station can stop for only ${num(f.decoyHours * 60)} minutes, and the grid operator needs an hour. First: does it fit? Only then: what does it cost?`,
  },
  'award:winter/show': {
    name: 'Who gets a contract?',
    say: 'The cheapest bids that fit get a contract: a capacity steering contract, CSC for short.',
    watch: 'Ask who has a contract. Hands up.',
    asks: [
      { q: 'Why not me?', a: 'Your price was above the last one that was needed, or somebody with the same price was earlier. Later in the game you can take part again.' },
      { q: 'Does it really go this fast?', a: 'No. After a real bid you hear within 14 days, and how the bids are weighed is not public.' },
      { q: 'Is this the price of electricity?', a: 'No. It is only the price of the promise.' },
    ],
  },
  'call:evening/ring': {
    name: '06:52, phones ring',
    say: 'It is 06:52, the day before. Whose phone is ringing? Pick up!',
    watch: 'Let it ring. After a few seconds the game goes on by itself.',
  },
  'call:evening/shown': {
    name: 'Who was called',
    say: 'They made a promise, and now they are called: tomorrow at 20:00 they use less. Nobody had to make a new bid.',
    watch: 'Who was called? Hands up. The cheapest contracts go first.',
    dont: 'Do not explain the day-ahead market yet. The next question is about it.',
    asks: [{ q: 'Can I refuse?', a: 'No. With a contract you can only accept.' }],
  },
  'question:early/open': {
    name: 'Question: must somebody else use more?',
    say: (f) => (f.call === 0
      ? `It is still 06:52. Suppose Kadijk uses ${mw(f.need)} less tomorrow. Must somebody elsewhere use ${mw(f.need)} more?`
      : `It is still 06:52. Tomorrow Kadijk will use ${mw(f.call)} less. Must somebody elsewhere use ${mw(f.call)} more?`),
    dont: 'Do not say that this question comes back in level 2.',
  },
  'question:early/shown': {
    name: 'Answer: no, the market is still open',
    say: 'No. Until 12:00 everybody can buy power for tomorrow on the day-ahead market. Whoever was called simply buys less, and the market takes care of the rest.',
    watch: 'Remember the percentage: in level 2 you can use it.',
  },
  'hold:evening/ready': {
    name: 'Thumbs ready',
    say: 'Who was called? Hands up. You keep the cable under the line: hold the button during your hour, four seconds long. The others say on their phones whether it will work.',
    watch: 'First comes a quiet hour, 19:00: then nobody holds. After Next the countdown runs, and nothing stops it.',
  },
  'hold:evening/run': {
    name: 'Delivery',
    say: 'Wait… and hold! Hold the line!',
    watch: 'Count the quarter-hours aloud with the room.',
  },
  'result:evening/show': {
    name: 'The meter',
    say: 'The meter has the last word, every quarter-hour. Only what was measured is paid.',
    watch: 'Not held? The reason is above. Did somebody let go? Do not look for who it was.',
    asks: [{ q: 'What if a real company does not deliver?', a: 'It is not paid for that time, and it can cost money. And the grid operator has to find another solution.' }],
  },
  'call:tennet/tennet': {
    name: '23:41, TenneT calls',
    say: 'Another day. It is 23:41, two days before. TenneT runs the national high-voltage grid, and that is full too. TenneT may use your contract as well.',
    watch: 'Phones ring again. After twelve seconds the game goes on by itself.',
  },
  'call:tennet/ring': {
    name: '06:52, your own grid operator calls',
    say: 'And now it is 06:52, the day before. Your own grid operator calls as well, for the same day.',
  },
  'call:tennet/shown': {
    name: 'Two messages',
    say: 'Two messages for one day. Read them closely: what do you have to deliver?',
    dont: 'Do not say which message counts. That is the next question.',
  },
  'question:latest/open': {
    name: 'Question: which message counts?',
    say: 'TenneT said 18:00. Your own grid operator said 18:00 and 20:00. What do you deliver?',
  },
  'question:latest/shown': {
    name: 'Answer: the latest',
    say: 'Accept both, follow the latest. That message already contains everything.',
    asks: [{ q: 'Since when can TenneT do this?', a: 'Since 1 November 2026.' }],
  },
  'hold:tennet/ready': {
    name: 'Thumbs ready',
    say: 'Two hours this time: 18:00 for TenneT and 20:00 for Kadijk. At 19:00 nobody holds. Look at your phone: which hours are yours?',
    watch: 'Nothing to deliver? Those people say on their phones whether the line will hold. After Next nothing stops the countdown.',
  },
  'hold:tennet/run': {
    name: 'Delivery',
    say: 'Hold… let go… and hold again!',
    watch: 'Count along, and call the hours: 18:00, 19:00, 20:00.',
  },
  'result:tennet/show': {
    name: 'The meter',
    say: '18:00 was for the high-voltage grid, 20:00 for your own district. One contract, two grid operators.',
    watch: 'Not held? The reason is above. Did somebody let go? Do not look for who it was.',
  },
  'story:summer/show': {
    name: 'Summer: too much sun',
    say: 'Now it is summer, a sunny Sunday. The offices are empty and the roofs are full of solar panels. Kadijk makes more power than the cable can take away.',
    watch: 'Point it out: the same cable, the other direction.',
  },
  'auction:summer/request': {
    name: 'A new request, now for MORE',
    say: (f) => `In spring there was a new flex request: ${mw(f.request)} more from the grid, on sunny days. The winter contracts promised less, so they do not help here.`,
    watch: 'After Next the clock starts at once.',
    dont: 'Do not say which of the four buttons that is.',
  },
  'auction:summer/open': {
    name: 'The second auction',
    say: 'Which customer helps now? Choose, name your price and sign. Look at the costs again: in summer they are different.',
    watch: 'Many people press the winter button first. Their phone tells them why that does not help.',
  },
  'award:summer/show': {
    name: 'Who gets a contract?',
    say: 'Same cable, opposite problem. Solar power that is used in Kadijk does not have to go through the cable. So now a contract goes to companies that can use more when the sun shines.',
  },
  'call:sunday/ring': {
    name: '06:52, phones ring',
    say: 'Saturday, 06:52. Tomorrow will be very sunny. Whose phone is ringing?',
    watch: 'They pick up, and the game goes on by itself.',
  },
  'call:sunday/shown': {
    name: 'Who was called',
    say: 'Tomorrow at 13:00 they use more: charge batteries, cool in advance, heat the pool.',
  },
  'hold:sunday/ready': {
    name: 'Thumbs ready',
    say: 'Holding the button now means: using more. First a quiet hour, 12:00. Then your hour, 13:00.',
    watch: 'Nothing to deliver? Those people say on their phones whether the line will hold. After Next nothing stops the countdown.',
  },
  'hold:sunday/run': {
    name: 'Delivery',
    say: 'Wait… and hold!',
    watch: 'Count the quarter-hours aloud with the room.',
  },
  'result:sunday/show': {
    name: 'The meter',
    say: 'Using more at the right moment relieves the cable as well.',
    watch: 'Not held? The reason is above. Did somebody let go? Do not look for who it was.',
  },
  'done:ahead/show': {
    name: 'Level 1: the result',
    say: 'Level 1 is done. Remember this: in the auction you sell a promise, not electricity. The call comes before 07:00, the day before.',
    watch: 'A star is missing? The reason is above, after “No star”. This is the best moment for a break.',
    asks: [{ q: 'So this is the day-ahead auction?', a: 'No. The day-ahead auction sells electricity, every day at 12:00. You are about to hear it close.' }],
  },

  // ------------------------------------------------------------ level 2
  'gate/show': {
    name: '12:00, the market closes',
    say: 'Another winter day. It is 12:00, the day before. The day-ahead market closes: everybody has bought or sold power for tomorrow.',
    watch: 'Stay silent for a moment after the slam. That sound is the border between the two levels.',
    dont: 'Do not say what this changes. The room finds out in a minute.',
  },
  'surprise:eagles/show': {
    name: '16:00, sea eagles',
    say: (f) => `The day itself, 16:00. Protected sea eagles fly over, so at 19:00 the wind turbines stand still. That puts ${mw(f.need)} too much on the cable.`,
    asks: [
      { q: 'Why not call the contracts?', a: 'Too late. A normal call has to be made by 07:00 the day before.' },
      { q: 'Does this really happen?', a: 'Wind turbines are sometimes stopped for birds, yes. GOPACS uses this story in its own workshop.' },
    ],
  },
  'debate:late/open': {
    name: 'Vote: must somebody else use more?',
    say: (f) => `Kadijk must use ${mw(f.need)} less. Must somebody elsewhere use ${mw(f.need)} more? Vote for yourself, and do not talk yet.`,
    watch: 'Keep a straight face: you can see the right answer. Are 85% or more right? Then the talking and the second vote are skipped.',
    dont: 'Do not use the word “balance”.',
  },
  'debate:late/talk': {
    name: 'Convince your neighbour',
    say: 'What did your neighbour vote, and why? Convince each other. In a moment we vote again.',
    watch: 'Walk around. Halfway, ask aloud: “What closed at 12:00 yesterday?” Find somebody who explains it well.',
    dont: 'Do not explain anything before they have voted again.',
  },
  'debate:late/again': {
    name: 'Vote again',
    say: 'Vote once more. You may change your mind.',
    watch: 'The bars start with the first vote and move when somebody votes again. Anyone who does nothing keeps their first answer.',
  },
  'debate:late/shown': {
    name: 'Answer: yes, MW for MW',
    say: 'The day before, the answer was no. Now it is yes. Who can explain that? … Then the market was still open, and it found the balance. Now everybody has bought and sold. What you take away here, you must add somewhere else.',
    watch: 'Stop after the question. Let two or three people answer before you say the rest.',
    agreed: 'Nearly everybody was right at once. Let one of them explain it before you do.',
  },
  'level:intra/show': {
    name: 'Level 2: goal and actions',
    say: 'Level 2 is the day itself, and now you have two goals: relieve the cable, and keep the country in balance. This is called redispatch.',
    watch: 'Read the three actions aloud. Everybody can take part, with or without a contract.',
  },
  'order:eagles/example': {
    name: 'Example: two orders',
    say: 'The bakery had bought its power for €150 and sells it back for €240. The greenhouse buys it for €80. The grid operator pays the difference: €160.',
    asks: [{ q: 'What do I sell? I only use power.', a: 'You had already bought it. Using less means selling it back.' }],
  },
  'order:eagles/open': {
    name: 'Place orders',
    say: (f) => `Two things at the same moment: ${mw(f.need)} less in Kadijk, and ${mw(f.need)} more elsewhere. Choose one customer and name your price. You may change it until time is up.`,
    watch: 'Everybody ready? The clock runs on, because they may still change their price. One side short? Say which one, and add 20 seconds, but only once.',
    asks: [{ q: 'Why would I pay to help?', a: 'You get extra power, and for less than the normal price.' }],
  },
  'match:eagles/inside': {
    name: 'Step 1: sellers in Kadijk',
    say: 'First the cheapest sellers in Kadijk. That relieves the cable. But look at the scales: now the country is out of balance.',
  },
  'match:eagles/both': {
    name: 'Step 2: buyers elsewhere',
    say: 'Now the best buyers elsewhere, with just as many MW. So the country is in balance again.',
    dont: 'Do not say yet what the grid operator pays. That is the next question.',
    asks: [{ q: 'Why was my order not used?', a: 'Others had a better price, or the same price but earlier. Or there were too few orders on the other side. Your phone says which.' }],
  },
  'question:spread/open': {
    name: 'Question: what does the operator pay?',
    say: 'Look at the two amounts. What does the grid operator pay in the end?',
  },
  'question:spread/shown': {
    name: 'Answer: the difference',
    say: (f) => (f.buys < 0
      ? `The sellers get ${eur(f.sells)}, and this time the buyers get ${eur(-f.buys)} as well. The grid operator pays both.`
      : `${f.supposed ? 'Suppose the' : 'The'} sellers get ${eur(f.sells)}, the buyers pay ${eur(f.buys)}. The grid operator pays the difference. That is called the spread.`),
  },
  'hold:eagles/ready': {
    name: 'Find your partner',
    say: 'Look for the name on your phone, and wave. You deliver at the same moment: 19:00.',
    watch: 'They can stay seated. Partner not found? Just hold. The others say on their phones whether it will work. After Next nothing stops the countdown.',
  },
  'hold:eagles/run': {
    name: 'Delivery',
    say: 'Thumbs ready… and hold! Both sides, together!',
    watch: 'Keep both numbers up. When one side lets go, the country is out of balance.',
  },
  'result:eagles/show': {
    name: 'The meter',
    say: 'Both have to be right: the cable and the country. And look at what one MWh cost.',
    watch: 'Compare the price with level 1. Not held? The reason is above. Do not look for who let go.',
  },
  'surprise:frost/show': {
    name: '21:00, colder than forecast',
    say: (f) => `It is 21:00, the evening before. Tomorrow will be colder than forecast. At 19:00 that puts ${mw(f.need)} too much on the cable.`,
  },
  'order:frost/open': {
    name: 'Place orders',
    say: 'You know how it works now. Look at both columns: where are you needed?',
    watch: 'Everybody ready? The clock runs on, because they may still change their price. Is one side short? Say which one.',
  },
  'question:noord/open': {
    name: 'Question: an order from Noord?',
    say: 'The best buy order comes from Noord. But the cable there is full too. Will GOPACS use this order?',
  },
  'question:noord/shown': {
    name: 'Answer: not from Noord',
    say: 'No. A solution may not cause a new traffic jam somewhere else.',
  },
  'match:frost/both': {
    name: 'The match',
    say: 'The cheapest sellers and the best buyers, with just as many MW on both sides. The order from Noord is left out.',
  },
  'hold:frost/ready': {
    name: 'Find your partner',
    say: 'Look for the name on your phone. You deliver together at 19:00.',
    watch: 'Nothing to deliver? Those people say on their phones whether the line will hold. After Next nothing stops the countdown.',
  },
  'hold:frost/run': {
    name: 'Delivery',
    say: 'Thumbs ready… and hold! Both sides, together!',
  },
  'result:frost/show': {
    name: 'The meter',
    say: 'Was the cable fine? Was the country fine? Both count.',
    watch: 'Not held? The reason is above. Did somebody let go? Do not look for who it was.',
  },
  'surprise:clouds/show': {
    name: '11:00, the clouds stay away',
    say: (f) => `A summer day, 11:00. More sun than forecast. At 14:00 Kadijk sends out ${mw(f.need)} more than the cable can carry.`,
    dont: 'Do not say that everything is the other way round now. Let them find out.',
  },
  'order:clouds/open': {
    name: 'Place orders',
    say: 'Think before you choose: what helps now?',
    watch: 'Now Kadijk needs buyers, and the sellers are elsewhere. Many people get it wrong first. Is one side short? Say which one.',
  },
  'match:clouds/both': {
    name: 'The match',
    say: 'Now the buyers are in Kadijk and the sellers elsewhere. The other way round, but the same idea.',
  },
  'hold:clouds/ready': {
    name: 'Find your partner',
    say: 'Look for the name on your phone. You deliver together at 14:00.',
    watch: 'Nothing to deliver? Those people say on their phones whether the line will hold. After Next nothing stops the countdown.',
  },
  'hold:clouds/run': {
    name: 'Delivery',
    say: 'Thumbs ready… and hold! Both sides, together!',
  },
  'result:clouds/show': {
    name: 'The meter',
    say: 'Batteries, cooling and laundry can take up too much sun, as long as everybody holds.',
    watch: 'Not held? The reason is above. Did somebody let go? Do not look for who it was.',
  },
  'done:intra/show': {
    name: 'Level 2: the result',
    say: 'Level 2 is done. Remember this: once the day-ahead market has closed, every MW here needs its opposite elsewhere, and the grid operator pays the difference.',
    watch: 'Compare the price with level 1. Is the day itself more expensive? Ask why.',
    asks: [
      { q: 'Why is the day itself more expensive?', a: 'With a contract one company changes its plan before the market closes. On the day itself two must act, and it has to be worth it for both.' },
      { q: 'Then why not use contracts for everything?', a: 'A forecast is never perfect. And a contract also costs money when nothing happens.' },
    ],
  },

  // ------------------------------------------------------------ looking back
  'again:place/open': {
    name: 'The same question: what is full?',
    say: 'You had this question before the game. What do you say now?',
  },
  'again:place/shown': {
    name: 'Answer: one cable',
    say: 'One cable is full, in one place. The country has enough electricity.',
    watch: 'Two bars? Compare them: before the game, and now.',
  },
  'again:contract/open': {
    name: 'The same question: what do you win?',
    say: 'This one you had before as well. What does a company win in a GOPACS auction?',
  },
  'again:contract/shown': {
    name: 'Answer: a contract',
    say: 'A contract, not a sale. The call comes later, the day before.',
  },
  'again:opposite/open': {
    name: 'The same question: and elsewhere?',
    say: 'And the last one: does anything have to happen elsewhere at that moment?',
  },
  'again:opposite/shown': {
    name: 'Answer: the balance',
    say: 'Everybody had already bought and sold. So what goes away here must come back somewhere else.',
  },
  'explain/ready': {
    name: 'Phones down, make pairs',
    say: 'Put your phones face down and make pairs. One explains GOPACS, the other listens. Then you swap.',
    watch: 'Same language together, if possible. One person left over? One group of three. Wait until it is quiet: after Next the turns follow by themselves.',
  },
  'explain/first': {
    name: 'Left explains',
    say: 'If you sit on the left, you begin: what is the problem, and how do you solve it together?',
    watch: 'Walk around and listen.',
  },
  'explain/swap': {
    name: 'What was forgotten?',
    say: 'Listeners: tap what your neighbour forgot. Then swap.',
  },
  'explain/second': {
    name: 'Right explains',
    say: 'Now the one on the right explains it.',
    watch: 'Walk around and listen.',
  },
  'explain/last': {
    name: 'What was forgotten?',
    say: 'Listeners: tap what your neighbour forgot.',
  },
  'explain/shown': {
    name: 'What the room said',
    say: 'The shortest bar was said least often. Who can explain that one?',
  },
  'final/room': {
    name: 'What this room did',
    say: 'This is what you did together.',
    watch: 'Ask two people what they have learned. Are there percentages? Compare before and after.',
  },
  'final/names': {
    name: 'Who stood out',
    say: 'Three ways to be good at this. A round of applause!',
    watch: 'Read the names aloud from this screen. If there are more than three, the big screen only shows how many.',
  },
  'debrief/clocks': {
    name: 'Talk: one question, two answers',
    say: 'Why did one question get two answers?',
    watch: 'Let two or three people speak before you show our answer.',
  },
  'debrief/clocks-answer': {
    name: 'Our answer: the market was open, or closed',
    say: 'It depends on the clock: before 12:00 the market finds the balance, after that the grid operator has to arrange it, MW for MW.',
  },
  'debrief/choice': {
    name: 'Talk: contract or redispatch?',
    say: 'Which of the two would suit a company that you know, and why?',
    watch: 'There is no right answer here. Ask for reasons.',
  },
  'debrief/money': {
    name: 'Talk: who paid whom?',
    say: 'Who paid whom: with a contract, and with redispatch?',
  },
  'debrief/money-answer': {
    name: 'Our answer: follow the money',
    say: 'With a contract there is one payer. With redispatch the buyers pay as well, and the grid operator adds the difference.',
  },
  'debrief/auction': {
    name: 'Talk: a colleague gets it wrong',
    say: 'A colleague says: “GOPACS now auctions tomorrow’s electricity!” What do you say?',
  },
  'debrief/auction-answer': {
    name: 'Our answer: contracts, for years',
    say: 'GOPACS auctions contracts, not electricity. Tomorrow’s electricity is sold on the day-ahead market.',
  },
  'debrief/bill': {
    name: 'Talk: what did it cost?',
    say: 'What did it cost, and who pays that in the end?',
  },
  'debrief/bill-answer': {
    name: 'Our answer: everybody pays',
    say: 'The grid operator pays first. In the end it is in everybody’s grid tariff.',
  },
  'debrief/left': {
    name: 'What this game left out',
    say: 'The real world is bigger than this game. Which of these matters to you?',
  },
  'reality/show': {
    name: 'This is real',
    say: 'These are real flex requests on GOPACS Auctions. The companies and prices in our game were invented. Is there a request in your region? Thank you for playing!',
  },
};
