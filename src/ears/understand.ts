/**
 * What a German sentence asks of the room, by plain rules over words and their stems. First its form: does it ask, order
 * or wish something, or does it only tell something? Only then its words count. So "Ich warte auf die Pause" does nothing,
 * though two words of it would. No machine behind it, no network, and nothing known of the picture: what may be asked for
 * now and which books there are is told from outside.
 */
export type Act = 'day' | 'weather' | 'warmer' | 'cooler' | 'read' | 'pause' | 'on' | 'yes' | 'back' | 'deaf'

export interface Meaning {
  /** `unclear`: meant for the room, but not understood. `none`: talk that is not meant for it. */
  act: Act | 'unclear' | 'none'
  /** Of a wish to be read to: the name of a book, or the kind of text. */
  book?: string
  kind?: 'poem' | 'story'
}

/** What is going on, as some words only mean something then. */
export interface Now {
  reading?: boolean
  paused?: boolean
  /** The room has proposed something. */
  offered?: boolean
  /** Something is there that can be sent away. */
  shown?: boolean
}
export interface Name {
  name: string
  /** Words that mean it. */
  called: RegExp
}

// JavaScript's \b does not know umlauts: letters are made plain before any word or pattern is compared.
const SPELL: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }
const spell = (s: string) => s.replaceAll(/[äöüß]/g, (c) => SPELL[c] as string)
const list = (words: string) => new Set(spell(words).split(' '))
const FILLERS = list('äh ähm öh hm hmm na ach och oh tja so also mal doch denn eigentlich bitte einfach eben halt schon ja wohl vielleicht jetzt nun gut okay ok komm hey hallo du nein nee bitteschön danke dann und aber')
/** Kept where a sentence may consist of nothing else. */
const YES = list('ja jo jau jawohl joa jep klar okay ok gern gerne sehr aber natürlich selbstverständlich einverstanden gute gut idee bitte unbedingt passt prima super genau mach tu das machen wir los in ordnung alles also na dann doch freilich sicher danke so machen wirs zeig zeige mir den weg perfekt wunderbar schön auf jeden fall von mir aus warum nicht')
const YES_SURE = /\b(ja|jo|jau|joa|jep|jawohl|klar|okay|ok|gerne?|natürlich|selbstverständlich|einverstanden|idee|unbedingt|passt|ordnung|sicher|freilich|jeden fall|mir aus|warum nicht|mach das|zeige? mir den weg|prima|super|perfekt)\b/

/** How an order begins. */
const ORDERS = list(
  'lies les lese lest vorlesen weiterlesen mach mache macht zeig zeige stell stelle dreh drehe schalt schalte spiel spiele erzähl erzähle geh gehe hör höre hört halt halte warte wart stopp stop blend blende schließ schließe klapp such suche nimm fahr fahre setz setze leg lege ruf rufe bestell bestelle sag sage gib lass öffne starte beende brich unterbrich vergiss schau guck kaufe schreib schreibe trag fang hol bring zieh komm sing erinnere wechsle wechsel schenk tu räum rede red sprich trink',
)
/** Orders somebody gives to a room rather than to a person. */
const TO_ROOM = list('spiel spiele schalt schalte dreh drehe stell stelle setz setze bestell bestelle öffne starte beende erinnere ruf rufe sag sage zeig zeige erzähl erzähle lies les such suche sing wechsle wechsel')
const THINGS = /\b(musik|radio|lied\w*|timer|wecker|heizung\w*|fernseher\w*|licht\w*|lampe\w*|uhrzeit|nachricht\w*|einkaufsliste|staubsauger\w*|\w*maschine|rollladen|rollo\w*|jalousie\w*|lauter|leiser|heller|dunkler|temperatur)\b/
const ASKS = list('wie was wann wo wer wen welche welcher welches welchen ob warum wieso woher wohin wieviel')
/** Verbs at the start of a question whose subject is not the person spoken to. */
const VERBS = list('ist sind wird werden regnet schneit scheint stürmt gewittert gibt kommt kann könnte soll muss müsste brauche brauch habe hab bleibt bleibts geht gehts lohnt steht hat klart zieht darf ists wirds gibts')
/** "Kannst du": a request. Every other question to a "du" is meant for a person. */
const REQUEST = /^(kannst|kannste|könntest|könnteste|würdest|magst|willst|darfst|möchtest|liest|machst|zeigst|erzählst|sagst|meinst|glaubst|denkst|weißt|hörst) (du|)/
/** "Was war heute noch mal?" asks for now all the same. */
const AGAIN = /\bwar (heute|das) noch (mal|einmal)\b/
const WISH = /\b(ich (will|möcht|möchte|hätte?|würde?|wünsche|mag|brauche?|bräuchte)|(möcht|möchte|hätte?|würde?|will) ich|hätte? gerne?|wir (möchten|wollen|hätten|würden))\b/
const PAST = /\b(war|warst|waren|hatte|hatten|hattest|wurde|wurden|ging|kam|sagte|gab|las|früher|gestern|damals|vorhin|neulich|letzte\w*|ge\w{3,}t|(?<!zu )ge\w{3,}en)\b/
/** Words of the room's own things that look like a past. */
const NO_PAST = /\b(gerne?|gedicht\w*|geschichte\w*|gewitter\w*|gemütlich\w*|gelb\w*|genug|gerade|gehen|geht|gerät|gesamt)\b/g

/** Nouns that may stand in an order to this room; any other means that something else is talked about. */
const KNOWN = /^(tag\w*|termin\w*|kalender\w*|plan|pläne|programm|tagesplan|tagesprogramm|wetter\w*|regen\w*|schirm\w*|sonne\w*|gewitter\w*|jacke|mantel|schnee|wind|himmel|grad|temperatur\w*|licht\w*|lampe\w*|lampenlicht|farbe|farbton|warmweiß|kaltweiß|tageslicht|ton|buch|bücher\w*|geschichte\w*|gedicht\w*|märchen\w*|vers\w*|text\w*|stück|einschlafen|vorlesen|lesen|hören|zuhören|mithören|ohren|mikrofon\w*|mikro|mikrophon\w*|pause|moment|momentchen|sekunde|augenblick|minute|stelle|anfang|ende|schluss|ruhe|idee|ordnung|dank|weg|heute|nachmittag\w*|vormittag\w*|abend\w*|morgen\w*|mittag\w*|bisschen|raum|zimmer|schönes|nächstes|anderes|etwas|was|bitte|ja|nein|du|sie|ihnen|ihr|okay|stopp|stop|hause|seite|zeile|strophe|satz|liebe\w*|lust|augen|fenster|blick|aussicht|vorschau|bericht|\w*bericht|uhr|minuten?)$/
const WEATHER = /\b(wetter\w*|regn\w*|regen\w*|schirm\w*|gewitter\w*|sonn(e|en|ig|enschein|enbrille|encreme)|schnei\w*|schnee|stürm\w*|sturm|windig|wind|bewölkt|wolken|trocken|nass|(dicke|warme|dünne) jacke|eine jacke|draußen|draussen|raus|grad|glatt|nebel\w*)\b/
const DAY = /\b(termin\w*|kalender\w*|tagesplan|tagesprogramm|tagesablauf|verabred\w*|vorhaben|agenda)\b/
const LIGHT = /\b(licht\w*|lampe\w*|beleuchtung|lichtfarbe|farbton)\b/
const WARM = /\b(wärme\w*|warm\w*|gemütlich\w*|gelb\w*|orange\w*|rötlich\w*|golden\w*|kuschel\w*|kerz\w*)\b/
const COOL = /\b(kühl\w*|kält\w*|kalt\w*|weiß\w*|blau\w*|bläulich\w*|tageslicht\w*|neutral\w*|sachlich\w*)\b/
const MORE = /\b(wärmer\w*|gemütlicher\w*|gelber|gelblicher|orangener|rötlicher|goldener|warmweiß\w*|warmes|warm)\b/
const LESS = /\b(kühler\w*|kälter\w*|kaltweiß\w*|weißer\w*|blauer|bläulicher|tageslicht\w*|neutraler|neutralweiß|kaltes|kühles|weißes)\b/
const READ = /\b(lies|les|lese|lest|liest|vorlies\w*|vorles\w*|vorzulesen|vorgelesen|lesen|erzähl\w*|gedicht\w*|geschicht\w*|märchen\w*|buch|bücher|vers|verse|poesie|lyrik)\b/
const PAUSE = /\b(stopp|stop|halt|haltet|anhalten|pause|pausier\w*|warte|wart|moment\w*|sekunde|augenblick|unterbrich|unterbrech\w*|innehalten|still|ruhe|ruhig|leise|psst|pst|schweig|sei still)\b/
const ON = /\b(weiter\w*|fortsetz\w*|fortfahr\w*|fort|weitermachen|los)\b/
const BACK = /\b(zurück|weg|ausblend\w*|ausmachen|schließ\w*|zuklapp\w*|zumach\w*|reicht|genug|fertig|abbrech\w*|vergiss|schluss|ende|beende\w*|aufräum\w*|verschwind\w*|wegmach\w*|wegräum\w*|wegtun|das wars|das war es)\b/
const EARS = /\b(mikro\w*|ohren|zuhör\w*|zuzuhören|mithör\w*|mitzuhören|mithörst|zuhörst|weghör\w*|lausch\w*|belausch\w*|abhör\w*|hinhör\w*)\b/

const plain = (text: string): string =>
  spell(
    text
    .toLowerCase()
    .replaceAll(/[’‘`´]/g, "'")
    .replaceAll(/\b(\p{L}+)'s\b/gu, '$1 es')
    .replaceAll(/(?<!\p{L})'?ne(n|m|r)?(?!\p{L})/gu, ' eine$1 ')
    .replaceAll(/(?<!\p{L})'n(?!\p{L})/gu, ' ein ')
    .replaceAll(/[^\p{L}\d ]+/gu, ' ')
    .replaceAll(/\bheut\b/g, 'heute')
    // As the recogniser mishears the start of an order.
    .replaceAll(/^((?:ach|komm|bitte|ja|okay) )?(?:ließ|wies|dies|liess|liest|lies) (?=(?:mir|uns|den|die|das|doch|mal|weiter|bitte|was|ein)\b)/g, '$1lies ')
    .replaceAll(/\b(was|wie) (is)\b/g, '$1 ist')
    .replaceAll(/\s+/g, ' ')
    .trim(),
  )
const spelled = (r: RegExp) => new RegExp(spell(r.source), r.flags)
const [aWEATHER, aDAY, aLIGHT, aWARM, aCOOL, aMORE, aLESS, aREAD, aPAUSE, aON, aBACK, aEARS, aYES, aWISH, aPAST, aNO_PAST, aREQUEST, aTHINGS, aKNOWN] = [WEATHER, DAY, LIGHT, WARM, COOL, MORE, LESS, READ, PAUSE, ON, BACK, EARS, YES_SURE, WISH, PAST, NO_PAST, REQUEST, THINGS, KNOWN].map(spelled) as [RegExp, RegExp, RegExp, RegExp, RegExp, RegExp, RegExp, RegExp, RegExp, RegExp, RegExp, RegExp, RegExp, RegExp, RegExp, RegExp, RegExp, RegExp, RegExp]

/** Small words that may stand in a few words thrown in, such as "Kleine Pause, bitte" or "Was von Rilke". */
const SMALL = list('ein eine einen einem einer eines kleine kleines kleiner kurz kurze kurzes etwas bisschen mehr weniger nicht so zu das die der den dem des es von vom aus mit zum zur fuer fürs heute heut noch nachmittag abend und was wie nochmal einmal lieber danke bitte schönes neues anderes nächstes hier da damit an auf im in viel ganz geht gehts los sehr gern gerne brüdern brüder joseph christian rainer maria gebrüder von du mir uns lass bei mir anfang farbe ton auch wieder langsam mal')
const TOPICS = [WEATHER, DAY, LIGHT, WARM, COOL, READ, PAUSE, ON, BACK, EARS].map((r) => new RegExp(spell(r.source), r.flags))

const REQUEST_PLAIN = aREQUEST
const PAUSE_PLAIN = aPAUSE

type Form = 'order' | 'wish' | 'request' | 'question' | 'bare' | 'tale'

/** A name set apart by a comma, at the start or the end: somebody else is spoken to. */
const calls = (text: string, names: readonly Name[]): boolean => {
  const found = /^(\p{Lu}\p{Ll}+), |, (\p{Lu}\p{Ll}+)[.!?]*$/u.exec(text.trim())
  const who = found?.[1] ?? found?.[2]
  if (!who || aKNOWN.test(spell(who.toLowerCase())) || names.some((n) => n.called.test(who))) return false
  const low = who.toLowerCase()
  return !FILLERS.has(low) && !YES.has(low) && !ORDERS.has(low) && !aPAUSE.test(spell(low))
}

/** Nouns the room has nothing to do with. Only where nouns are written large, as the recogniser does. */
const strange = (text: string, names: readonly Name[]): boolean =>
  text
    .split(/\s+/)
    .slice(1)
    .some((w) => {
      const bare = w.replaceAll(/[^\p{L}\d]/gu, '')
      return /^\p{Lu}\p{Ll}/u.test(bare) && !aKNOWN.test(spell(bare.toLowerCase())) && !names.some((n) => n.called.test(bare))
    })

const formOf = (words: string[], text: string, names: readonly Name[]): Form => {
  const all = words.join(' ')
  const [first = '', second = ''] = words
  if (aREQUEST.test(all)) return 'request'
  if (/^du (kannst|darfst|sollst|musst|koenntest|brauchst)\b/.test(all)) return 'request'
  if (/^(was|wie) (von|vom|aus)\b/.test(all)) return 'bare'
  if (ORDERS.has(first) && second !== 'ich') return 'order'
  if (ASKS.has(first) || (VERBS.has(first) && /\?\s*$/.test(text))) return 'question'
  if (aWISH.test(all)) return 'wish'
  if (VERBS.has(first) && /^(es|das|ich|heute|noch|die|der|mein\w*|man)$/.test(second)) return 'question'
  // A few words thrown in: nothing among them may be foreign to the room.
  const familiar = (w: string) => SMALL.has(w) || FILLERS.has(w) || TOPICS.some((r) => r.test(w)) || names.some((n) => n.called.test(w))
  if (words.length <= 7 && !/^(ich|er|sie|wir|ihr|du|es|das ist)\b/.test(all) && words.every(familiar)) return 'bare'
  return 'tale'
}

export const understand = (text: string, now: Now = {}, names: readonly Name[] = []): Meaning => {
  const whole = meant(text, now, names)
  if (whole.act !== 'none') return whole
  // "Meine Augen sind müde, lies du mir was": the order comes after what led to it. "Moment, es klingelt": before it.
  const parts = text.split(/[,.;!?] (?=\S)/)
  if (parts.length < 2 || calls(text, names)) return whole
  const last = parts.at(-1) as string
  const order = plain(last).split(' ')[0] as string
  if (ORDERS.has(order) || REQUEST_PLAIN.test(plain(last))) return meant(last, now, names)
  const first = plain(parts[0] as string).split(' ')
  if (now.reading && first.length <= 2 && first[0] !== 'warte' && first.every((w) => PAUSE_PLAIN.test(w) || FILLERS.has(w))) return meant(parts[0] as string, now, names)
  return whole
}

const meant = (text: string, now: Now, names: readonly Name[]): Meaning => {
  const none: Meaning = { act: 'none' }
  const whole = plain(text)
  if (!whole) return none
  const yes = whole.split(' ')
  // A yes counts only as an answer, and only if nothing else is said.
  if (yes.every((w) => YES.has(w)) && aYES.test(whole)) return now.offered ? { act: 'yes' } : now.paused && /^(ja|okay|ok|gerne?)?\s?(mach|los)/.test(whole) ? { act: 'on' } : none
  if (now.offered && /^(nein|nee|noe)( (danke|lieber nicht|nicht noetig|jetzt nicht))?$/.test(whole)) return { act: 'back' }

  // What only opens a sentence is left out, and with it the "du" of "Lies du mir was".
  const words = whole.split(' ').filter((w) => w !== 'bitte')
  if (!words.length) return none
  while (words.length > 1 && FILLERS.has(words[0] as string) && !(words[0] === 'halt' || (words[0] === 'du' && /^(kannst|darfst|sollst|musst|koenntest|brauchst|hoerst|liest|hast|bist)/.test(words[1] as string)))) words.shift()
  const s = words.join(' ')
  const form = formOf(words, text, names)
  const called = calls(text, names)
  const other = strange(text, names)
  const has = (r: RegExp) => r.test(s)
  const past = aPAST.test(s.replaceAll(aNO_PAST, '').replace(AGAIN, ''))
  const asks = form !== 'tale'
  const orders = asks && form !== 'question'
  const long = words.length > 14
  if (called || long) return none

  // Ears first: nobody should have to say twice that they do not want to be heard.
  if (has(aEARS) && !past) {
    const off = /\b(nicht|aus|ab|auf|weg\w*|zu|stumm|kein\w*|ausschalten|abschalten|abstellen|ausmachen|schluss|stopp|stop|beende)\b/.test(s)
    if (off && (orders || /\bdu\b.*(zuhoer|mithoer|lausch)/.test(s)) && !/^du hoerst/.test(s)) return { act: 'deaf' }
  }
  if (orders && /^(hoer|hoere)\b.*\b(nicht|weg)\b/.test(s) && !/\bauf mich\b/.test(s)) return { act: 'deaf' }

  const light = has(aLIGHT)
  const weather = has(aWEATHER)
  // The weather, also as "Wie warm wird es?", but not where somebody is, and not as it was elsewhere.
  if (!past && form !== 'tale' && form !== 'wish' && !light) {
    const only = /\b(draussen|raus)\b/.test(s) && !aWEATHER.test(s.replaceAll(/\b(draussen|raus)\b/g, ''))
    const feels = /\b(wie|es|so)\b.*\b(warm|kalt|heiss|schoen|aus|da)\b|\bwie (ist|wird|sieht) es\b/.test(s)
    const to = form === 'request' ? /^(kannst|kannste|koenntest|meinst|glaubst|denkst|weisst|zeigst|sagst|du kannst)/.test(s) : true
    if (to && ((weather && (!only || feels || form === 'bare' || /\bfenster\b/.test(s))) || (form === 'question' && /\bwie (warm|kalt|heiss|viel grad)\b/.test(s) && /\bes\b/.test(s)))) {
      if (!other || form === 'question') return { act: 'weather' }
    }
    if (orders && /\bfenster\b/.test(s) && /^(zeig|zeige|schau|guck)/.test(s)) return { act: 'weather' }
  }

  // The lamp: as wished for, or as complained about.
  const shade = has(aWARM) || has(aCOOL)
  if (shade && !past && !weather) {
    const complaint = /\b(?:zu|so|nicht so)( \w+)? (\w+)\b/.exec(s)
    const wrong = complaint ? s.slice(complaint.index) : ''
    const ordered = asks && (form !== 'question' || /^geht (das|es)\b/.test(s) || light)
    const about = light || (!other && !/\b(mir|dir|ihm|ihr) (ist|war)\b|\b(ist|war) (mir|dir|ihm|ihr)\b|\bes ist\b/.test(s))
    if (about && !(other && !light) && !(form === 'question' && /^(was|wer|wo|wann|warum)\b/.test(s))) {
      if (ordered && has(aMORE) && !/\bzu warm\w*\b/.test(s)) return { act: 'warmer' }
      if (ordered && has(aLESS) && !/\bzu (kalt|weiss|kuehl)\w*\b/.test(s)) return { act: 'cooler' }
      if (light && wrong && /\b(zu|so)\b/.test(wrong)) {
        if (aCOOL.test(wrong)) return { act: 'warmer' }
        if (aWARM.test(wrong)) return { act: 'cooler' }
      }
      if (light && orders && has(aWARM)) return { act: 'warmer' }
      if (light && orders && has(aCOOL)) return { act: 'cooler' }
    }
  }

  // While somebody reads, its few words come before everything else that could be meant by them.
  const goes = /^((okay|gut|na|dann|und) )*(lies|les|lese|mach|geh|geht|gehts|erzaehl|red|sprich|fahr|setz|kannst|du kannst|wo |weiter|los|bitte|jetzt|so)/.test(s) || form === 'bare' || form === 'request'
  if (now.reading || now.paused) {
    if (orders && !other && has(aON) && goes && !/\bnicht weiter\b/.test(s)) return { act: 'on' }
    if (orders && (!other || aPAUSE.test(words[0] as string)) && /\bhoer\b.*\bauf\b/.test(s) && !/\bauf zu (?!lesen|vorlesen|reden|sprechen|erzaehlen)/.test(s)) return { act: 'pause' }
    if (orders && !/\bwir\b/.test(s) && (has(aPAUSE) || /\bhalt(e)?\b.*\ban\b/.test(s)) && (!other || aPAUSE.test(words[0] as string))) return { act: 'pause' }
  }

  // Reading aloud.
  const book = names.find((n) => n.called.test(text))
  const listens = /\b(hoeren|lauschen|vorlesen|lesen|vor|vorgelesen)\b/.test(s)
  if (!past || /\bvorgelesen\b/.test(s)) {
    const reads = has(aREAD)
    const mine = !/^(willst|moechtest|hoerst|liest|magst) du\b(?!.*\b(mir|uns|vor|vorlesen)\b)/.test(s)
    const wished = orders && mine
    if (book && wished && (reads || listens || form === 'bare' || form === 'order' || /\bwaere\b/.test(s))) return { act: 'read', book: book.name }
    if (book && /\b(waere|moecht\w*|lies)\b/.test(s)) return { act: 'read', book: book.name }
    if (wished && reads && !other && (form !== 'wish' || listens || /\b(gedicht|geschichte|maerchen)/.test(s)) && (form !== 'bare' || /\b(gedicht|geschichte|maerchen|vorlesen|buch)/.test(s)) && !/\b(kaufen|suche|schreib\w*|ich lese|selbst|selber)\b/.test(s)) {
      const kind = /\bgedicht|\bvers|poesie|lyrik/.test(s) ? 'poem' : /\bgeschicht|maerchen|\berzaehl/.test(s) ? 'story' : undefined
      return kind ? { act: 'read', kind } : { act: 'read' }
    }
  }

  // The day of the person, not that of somebody else.
  if (!/\b(dein\w*|euer|eure\w*|euch|ihr|er|sie|wir|uns|du)\b/.test(s.replace(/^(kannst|kannste|koenntest|zeigst|sagst|weisst|magst|wuerdest) du|^du (kannst|koenntest)/, '')) || /\bwir heute\b/.test(s)) {
    const today = /\b(heute|tag|tages|nachher|spaeter|naechstes)\b/.test(s)
    if (asks && has(aDAY) && form !== 'wish' && !other) return { act: 'day' }
    if (asks && /\bmein(en|em|es)? (tag|plan|programm|kalender)\b/.test(s) && !past) return { act: 'day' }
    if (form === 'question' && today && !other && !/\b(guten|schoenen)\b/.test(s) && /^(wie|was|ist|steht|habe|hab|gibt|liegt|kommt|muss|wo muss|wann)\b/.test(s) && (/\b(an|vor|ich|mir|mich|los|alles|tag)\b/.test(s) || /^wie (wird|sieht|ist) (es|das)\b/.test(s)) && !/\bich\b.*\b(essen|kochen|anziehen|einkaufen)\b/.test(s)) return { act: 'day' }
  }

  // Away with what is there.
  if (now.shown || now.reading || now.paused) {
    const sends = orders && !other && has(aBACK) && !/^(gib|nimm|bring|tritt|ruf|komm|leg|geh weg|zieh|fahr)\b/.test(s) && !/\b(genug (geld|zeit)|tuer)\b/.test(s)
    const shuts = orders && !other && (/\bmach\b.*\b(zu|aus)\b/.test(s) || /\b(blend|blende)\b.*\baus\b/.test(s) || /\bklapp\w*\b.*\bzu\b/.test(s))
    const done = /\b(das|es) (reicht|wars|war es|genuegt)\b|^(danke )?reicht\b|\bbrauche?\b.*\bnicht mehr\b|^genug\b|^(fertig|schluss|ende)$|\blass (es )?gut sein\b/.test(whole)
    if ((sends || shuts || done) && !light && !/\bich (bin|komme|rufe?|gehe)\b/.test(s)) return { act: 'back' }
  }

  // Not understood, but said to the room: a thing it could be thought to have, or a question for somebody who knows all.
  const [first = ''] = words
  const machine = aTHINGS.test(s) && orders
  const knows = form === 'question' && !past && !/\b(du|dir|dich|dein\w*|ihr|euch|er|sie|wir|uns|hier|denn das)\b/.test(s) && /^(wie (spaet|viel|viele|gross|hoch|weit|alt|heisst|lange)|was (ist|sind|heisst|bedeutet|kostet|kannst)|wo (liegt|ist)|wer war)\b/.test(s)
  const order = form === 'order' && TO_ROOM.has(first) && !/\b(dir|dich|euch)\b/.test(s)
  const request = (/^(kannst|kannste|koenntest|wuerdest) du\b/.test(s) || /^kannste\b/.test(s)) && !/\b(beim|helfen|abholen|kommen|mitbringen|mitkommen|bitte kurz)\b/.test(s)
  if (!past && (machine || knows || order || request)) return { act: 'unclear' }
  return none
}
