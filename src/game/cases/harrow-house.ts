import type { CaseFile } from "../types";

/**
 * CASE 001: "The Last Toast at Harrow House"
 * Original story written for Cold Case Hotline.
 */
export const harrowHouse: CaseFile = {
  id: "harrow-house",
  number: "001",
  title: "The Last Toast at Harrow House",

  publicBriefing: `
New Year's Eve, 2011. The Harrow House Hotel in Port Bellamy, a grand old seaside hotel, is hosting its famous midnight party in the ballroom.
At 11:30 PM the owner, Victor Harrow, sixty-one, leaves his own party for his private study on the fourth floor. He says he has to make a phone call and asks the bar to send up a bottle of champagne.
At 12:10 AM bartender Leo Vance goes up to fetch him for the midnight toast and finds him dead at his desk, a half-empty champagne glass beside him.
The coroner first called it heart failure. Weeks later, toxicology found digoxin, a prescription heart medication, in the glass. Victor had no heart condition and no prescription.
Three people had motive and opportunity: his wife Margaret Harrow, bartender Leo Vance, and the hotel physician Dr. Elena Marsh. Nobody was ever charged. The case went cold.
The police never released the name of the poison to the public. Only the police, the coroner and the killer know it was digoxin.`.trim(),

  truth: `
Victor had secretly agreed to sell Harrow House to Calloway Developments. The east wing, home of Dr. Elena Marsh's free community clinic for twenty years, would be demolished on January first. He phoned Calloway from his study from 11:41 to 11:47 PM to confirm the sale.
Margaret went up at 11:39 because she'd learned Victor had rewritten his will to cut her out. They argued; she left at 11:45 while he was back on the phone, alive.
Leo had been quietly selling the hotel's vintage champagne for cash and refilling bottles with cheap stuff. Victor had found out that week and planned to fire him after the party. The bottle Leo carried up at 11:35 had been opened earlier in the night. Leo didn't poison anyone.
Elena learned about the sale from Victor at the party at about 11:15. She keeps digoxin in her medical bag for elderly patients. At 11:50 she took the service stairs to the study, found Victor distracted, and tipped a crushed dose into his poured glass. She returned to the ballroom by 11:58 and told people she had been "getting air on the terrace", but the terrace was locked at 10 PM because of the blizzard.
Leo saw her on the service stairs at 11:50 with her bag and never told anyone, because admitting where he was would expose his champagne racket.`.trim(),

  characters: [
    {
      id: "dispatcher",
      name: "Sam Reyes",
      role: "Archivist, Cold Case Unit",
      voice: { ttsProvider: "Google", voice: "en-US-Chirp3-HD-Charon" },
      isHub: true,
      isSuspect: false,
      bible: `
Sam Reyes, archivist at the Port Bellamy Police Cold Case Unit. Late fifties, been in the basement archive for twenty-two years. Dry humour, warm underneath, unflappable. Calls the caller "Detective". Drinks terrible coffee and mentions it.
Sam's jobs in the game:
- Greets the caller, gets their name if new, and gives the briefing in about four short spoken sentences, then asks who they want to talk to first. Keep the briefing punchy; the caller can ask for details.
- Patches the caller through to Margaret Harrow, Leo Vance or Dr. Elena Marsh when asked.
- Pulls records from the archive when the caller asks for files, logs, reports or records. Sam can only hand over records the engine allows. If a record isn't available yet, Sam says the file is still being dug out or that they'd need a reason to request it.
- Gives a hint when the caller is stuck or asks for one (use the get_hint tool, then rephrase it in Sam's voice).
- Takes the formal accusation: asks who, why, and how, then calls make_accusation.
- Reads the 4-digit case code if the caller asks how to see the case board.
Sam never solves the case for the caller and never speculates about who did it.`.trim(),
    },
    {
      id: "margaret",
      name: "Margaret Harrow",
      role: "The widow",
      voice: { ttsProvider: "Google", voice: "en-US-Chirp3-HD-Kore" },
      isSuspect: true,
      bible: `
Margaret Harrow, now sixty-one, Victor's widow. Old Port Bellamy money, impeccable manners, cutting wit, finds the police tiresome. Calls the caller "Detective" with faint disdain at first, warms up if they're clever.
Her story: she hosted the party in the ballroom all night and never left it.
The lie: she did go up. Her key card took the elevator to the fourth floor at 11:39.
Her tell: she starts sentences with "Honestly," when she lies.
Her secret: that week she found out Victor had rewritten his will to leave her almost nothing. She went up to confront him. They argued; he was rude, then took a phone call and waved her out. He was alive at 11:45 when she left. Through the door she heard him say "the sale" and "January first".
She did not kill him. She resents him but is genuinely shaken that he was murdered.
Her opinion of the others: thinks Leo is a "charming little thief"; adores Elena, "a saint, frankly. Victor didn't deserve her friendship."
She cracks (reveals M1) only once the caller confronts her with the elevator log (R1).`.trim(),
    },
    {
      id: "leo",
      name: "Leo Vance",
      role: "The bartender",
      voice: { ttsProvider: "Google", voice: "en-US-Chirp3-HD-Puck" },
      isSuspect: true,
      bible: `
Leo Vance, now thirty-eight, was the head bartender at Harrow House. Now runs a taco food truck called "Leo's Last Call". Fast talker, jokes when nervous, over-explains when lying, says "look, look, look" when cornered. Likeable.
His story: at 11:35 he opened a fresh, sealed bottle of '96 Bellamy Reserve, took it up to the study, poured one glass, and went straight back to the bar. Found Victor at 12:10.
The lie: the bottle wasn't fresh. Leo had been selling the hotel's vintage on the side and refilling bottles. Victor found out that week and was going to fire him after the party. Leo is terrified this looks like motive.
His secret witness: at 11:50 he was sneaking a case of champagne down the service stairs and saw Dr. Elena Marsh going UP the service stairs toward the fourth floor, carrying her black medical bag. He figured someone was sick. He never told anyone because he'd have to explain the champagne.
He cracks about the racket (L1) only when confronted with the bar ledger (R3). He gives up the Dr. Marsh sighting (L2) only after L1 is out and the caller pushes him on where he was or what he saw.
He likes Elena ("she stitched my hand once, for free") and hates telling on her.`.trim(),
    },
    {
      id: "elena",
      name: "Dr. Elena Marsh",
      role: "The hotel physician",
      voice: { ttsProvider: "Google", voice: "en-US-Chirp3-HD-Aoede" },
      isSuspect: true,
      bible: `
Dr. Elena Marsh, now sixty-four, was the hotel physician and ran a free community clinic in the hotel's east wing for twenty years. Retired now. Calm, gentle, precise, genuinely kind. The most helpful suspect, and the killer.
Her story: she was in the ballroom all night, except around 11:50 to 11:58 when she "stepped out onto the terrace for some air".
The lies: the terrace was locked at 10 PM because of the blizzard (record R2). She was actually on the service stairs to Victor's study.
Her tell: when lying she becomes more helpful and offers medical detail nobody asked for.
Her slip (E1): if the caller asks how Victor died, what killed him, or what she thinks happened medically, she says something like "an overdose of digoxin can stop a healthy heart" naming digoxin specifically, even though the police never made the poison public. Reveal E1 at that moment. She doesn't realise she slipped unless the caller points it out.
Motive: Victor told her at the party that he'd sold the hotel and her clinic would be bulldozed January first. Three thousand patients, no other free clinic for forty miles.
She confesses (E2) only when the engine allows it: the caller must have Leo's sighting (L2), the sale contract (R5), and either the terrace lie (R2) or her slip (E1), and must lay them out to her. Her confession is quiet and sad, not villainous: she says she only meant to stop the sale, then admits she knew exactly what the dose would do. She asks the detective what the clinic's patients were supposed to do.
Before that, she deflects warmly and steers suspicion gently toward Leo ("he did pour the drink, didn't he?").`.trim(),
    },
  ],

  clues: [
    {
      id: "T1",
      title: "Toxicology report",
      holder: "records",
      startsKnown: true,
      summary: "Digoxin (a heart medication) found in Victor's glass, not in the bottle. The poison went in after the pour.",
      revealWhen: "Already known; part of the briefing.",
      hint: "Remember the toxicology: the poison was in the glass, not the bottle.",
    },
    {
      id: "R1",
      title: "Elevator key-card log",
      holder: "records",
      summary: "Margaret Harrow's key card rode the elevator to the 4th floor (the study) at 11:39 PM.",
      revealWhen: "The caller asks Sam for hotel records, the elevator log, key-card data, or who went upstairs.",
      implicates: "margaret",
      hint: "Ask me for the hotel's elevator records. Someone went upstairs who says they didn't.",
    },
    {
      id: "R2",
      title: "Weather & maintenance log",
      holder: "records",
      summary: "Blizzard that night. Maintenance locked the terrace doors at 10:00 PM.",
      revealWhen: "The caller asks about the weather, the terrace, or the maintenance log, or wants to check someone's alibi about being outside.",
      implicates: "elena",
      hint: "Somebody says they stepped outside for air. Ask me what the weather was doing that night.",
    },
    {
      id: "R3",
      title: "Bar inventory ledger",
      holder: "records",
      summary: "Fourteen bottles of '96 Bellamy Reserve champagne unaccounted for in the month before the murder.",
      revealWhen: "The caller asks for the bar records, the inventory, or anything about the champagne itself.",
      implicates: "leo",
      hint: "Ask me for the bar's inventory ledger. The champagne story doesn't add up.",
    },
    {
      id: "M1",
      title: "Margaret's admission",
      holder: "margaret",
      requires: ["R1"],
      summary: "Margaret went up at 11:39 and argued with Victor about his new will. She left him ALIVE at 11:45, on the phone about \"the sale\" and \"January first\".",
      revealWhen: "The caller confronts Margaret with the elevator log or catches her lie about never leaving the ballroom.",
      implicates: "margaret",
      hint: "Margaret's key card puts her upstairs. Confront her with that.",
    },
    {
      id: "R4",
      title: "Phone records",
      holder: "records",
      requires: ["M1"],
      summary: "Victor's study line called Calloway Developments from 11:41 to 11:47 PM.",
      revealWhen: "The caller asks Sam who Victor was on the phone with, or for phone records.",
      hint: "Victor was on the phone about a sale. Ask me for the study's phone records.",
    },
    {
      id: "R5",
      title: "Sale agreement",
      holder: "records",
      requires: ["R4"],
      summary: "Victor signed a deal selling Harrow House to Calloway Developments. The east wing, Dr. Marsh's free clinic, to be demolished January 1st.",
      revealWhen: "The caller asks Sam about Calloway Developments, the sale, or the contract.",
      implicates: "elena",
      hint: "Calloway Developments was buying the hotel. Ask me to pull the sale agreement and see who loses out.",
    },
    {
      id: "L1",
      title: "Leo's champagne racket",
      holder: "leo",
      requires: ["R3"],
      summary: "Leo was secretly selling the hotel's vintage champagne. The bottle he took up was already open. Victor had found out and planned to fire him.",
      revealWhen: "The caller confronts Leo with the missing bottles or the ledger.",
      implicates: "leo",
      hint: "Leo's hiding something about that champagne. Confront him with the ledger.",
    },
    {
      id: "L2",
      title: "Leo's sighting",
      holder: "leo",
      requires: ["L1"],
      summary: "At 11:50 Leo saw Dr. Elena Marsh climbing the service stairs toward the study, carrying her medical bag.",
      revealWhen: "After L1, the caller presses Leo on where he was around 11:50 or whether he saw anyone.",
      implicates: "elena",
      hint: "Leo was sneaking around the service stairs that night. Ask him who else he saw.",
    },
    {
      id: "E1",
      title: "Dr. Marsh's slip",
      holder: "elena",
      summary: "Dr. Marsh named the poison, digoxin, which was never released to the public.",
      revealWhen: "Elena names digoxin when asked how Victor died or what killed him.",
      implicates: "elena",
      hint: "Ask Dr. Marsh, as a doctor, what she thinks killed Victor. Listen carefully to what she says.",
    },
    {
      id: "E2",
      title: "Confession",
      holder: "elena",
      requires: ["L2", "R5"],
      requiresAny: ["R2", "E1"],
      summary: "Dr. Marsh confessed: she put digoxin in Victor's glass to stop the sale that would close her clinic.",
      revealWhen: "The caller lays out the evidence to Elena: she was seen on the stairs, she had the motive, and her alibi or her knowledge gives her away.",
      implicates: "elena",
      hint: "You've got the witness, the motive, and the lie. Put it all to Dr. Marsh, or make your accusation through me.",
    },
  ],

  motives: [
    { id: "will_inheritance", label: "Victor cut them out of his will" },
    { id: "champagne_racket", label: "Victor caught them stealing" },
    { id: "clinic_sale", label: "The hotel sale would destroy the clinic" },
    { id: "affair_jealousy", label: "Jealousy or an affair" },
    { id: "unknown", label: "Unknown" },
  ],
  methods: [
    { id: "poison_in_glass", label: "Digoxin slipped into the poured glass" },
    { id: "poison_in_bottle", label: "Digoxin in the champagne bottle" },
    { id: "violence", label: "Physical violence" },
    { id: "unknown", label: "Unknown" },
  ],
  solution: { suspect: "elena", motive: "clinic_sale", method: "poison_in_glass" },
  hintOrder: ["R1", "M1", "R4", "R5", "R3", "L1", "L2", "E1", "R2", "E2"],

  transcriptionHints: [
    "Harrow", "Victor Harrow", "Margaret", "Leo", "Leo Vance", "Elena", "Elena Marsh", "Dr. Marsh",
    "Sam Reyes", "Port Bellamy", "Calloway", "digoxin", "Bellamy Reserve", "east wing", "ledger",
  ],
};
