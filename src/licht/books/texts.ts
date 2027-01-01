/**
 * What the four books on the sideboard hold. Free of rights in Germany: each author has been dead for more than 70 years.
 * Wording as on de.wikisource.org, old spelling included; editions and addresses stand in docs/sketches.md.
 */
export type Name = 'grimm' | 'eichendorff' | 'rilke' | 'morgenstern'

export interface Piece {
  title: string
  /** Lines of a verse, an empty one between stanzas; or one long line of prose. */
  text: string
}
export interface Book {
  name: Name
  /** On the spine and, as light, above the book. */
  title: string
  author: string
  /** The name as it stands on the spine. */
  short: string
  /** Words that mean this book. */
  called: RegExp
  cloth: string
  pieces: Piece[]
}

export const BOOKS: readonly Book[] = [
  {
    name: 'eichendorff',
    title: 'Mondnacht',
    author: 'Joseph von Eichendorff',
    short: 'Eichendorff',
    called: /mondnacht|sehnsucht|eichendorff/i,
    cloth: '#31465a',
    pieces: [
      {
        title: 'Mondnacht',
        text: `Es war, als hätt’ der Himmel
Die Erde still geküßt,
Daß sie im Blütenschimmer
Von ihm nun träumen müßt’.

Die Luft ging durch die Felder,
Die Aehren wogten sacht,
Es rauschten leis die Wälder,
So sternklar war die Nacht.

Und meine Seele spannte
Weit ihre Flügel aus,
Flog durch die stillen Lande,
Als flöge sie nach Haus.`,
      },
      {
        title: 'Sehnsucht',
        text: `Es schienen so golden die Sterne,
Am Fenster ich einsam stand
Und hörte aus weiter Ferne
Ein Posthorn im stillen Land.
Das Herz mir im Leib entbrennte,
Da hab’ ich mir heimlich gedacht:
Ach, wer da mitreisen könnte
In der prächtigen Sommernacht!

Zwei junge Gesellen gingen
Vorüber am Bergeshang,
Ich hörte im Wandern sie singen
Die stille Gegend entlang:
Von schwindelnden Felsenschlüften,
Wo die Wälder rauschen so sacht,
Von Quellen, die von den Klüften
Sich stürzen in die Waldesnacht.

Sie sangen von Marmorbildern,
Von Gärten, die über’m Gestein
In dämmernden Lauben verwildern,
Palästen im Mondenschein,
Wo die Mädchen am Fenster lauschen,
Wann der Lauten Klang erwacht,
Und die Brunnen verschlafen rauschen
In der prächtigen Sommernacht. –`,
      },
    ],
  },
  {
    name: 'grimm',
    title: 'Die Sternthaler',
    author: 'Brüder Grimm',
    short: 'Brüder Grimm',
    called: /stern-?t(h)?aler|grimm|märchen|geschichte/i,
    cloth: '#7a3428',
    pieces: [
      {
        title: 'Die Sternthaler',
        text: 'Es war einmal ein kleines Mädchen, dem war Vater und Mutter gestorben, und es war so arm, daß es kein Kämmerchen mehr hatte darin zu wohnen und kein Bettchen mehr darin zu schlafen und endlich gar nichts mehr als die Kleider auf dem Leib und ein Stückchen Brot in der Hand, das ihm ein mitleidiges Herz geschenkt hatte. Es war aber gut und fromm. Und weil es so von aller Welt verlassen war, gieng es im Vertrauen auf den lieben Gott hinaus ins Feld. Da begegnete ihm ein armer Mann, der sprach „ach, gib mir etwas zu essen, ich bin so hungerig.“ Es reichte ihm das ganze Stückchen Brot und sagte „Gott segne dirs“ und gieng weiter. Da kam ein Kind das jammerte und sprach „es friert mich so an meinem Kopfe, schenk mir etwas, womit ich ihn bedecken kann.“ Da that es seine Mütze ab und gab sie ihm. Und als es noch eine Weile gegangen war, kam wieder ein Kind und hatte kein Leibchen an und fror: da gab es ihm seins: und noch weiter, da bat eins um ein Röcklein, das gab es auch von sich hin. Endlich gelangte es in einen Wald, und es war schon dunkel geworden, da kam noch eins und bat um ein Hemdlein, und das fromme Mädchen dachte „es ist dunkle Nacht, da sieht dich niemand du kannst wohl dein Hemd weg geben,“ und zog das Hemd ab und gab es auch noch hin. Und wie es so stand und gar nichts mehr hatte, fielen auf einmal die Sterne vom Himmel, und waren lauter harte blanke Thaler: und ob es gleich sein Hemdlein weg gegeben, so hatte es ein neues an und das war vom allerfeinsten Linnen. Da sammelte es sich die Thaler hinein und war reich für sein Lebtag.',
      },
    ],
  },
  {
    name: 'rilke',
    title: 'Der Panther',
    author: 'Rainer Maria Rilke',
    short: 'Rilke',
    called: /panther|herbsttag|rilke/i,
    cloth: '#5f6350',
    pieces: [
      {
        title: 'Der Panther',
        text: `Sein Blick ist vom Vorübergehn der Stäbe
so müd geworden, daß er nichts mehr hält.
Ihm ist, als ob es tausend Stäbe gäbe
und hinter tausend Stäben keine Welt.

Der weiche Gang geschmeidig starker Schritte,
der sich im allerkleinsten Kreise dreht,
ist wie ein Tanz von Kraft um eine Mitte,
in der betäubt ein großer Wille steht.

Nur manchmal schiebt der Vorhang der Pupille
sich lautlos auf –. Dann geht ein Bild hinein,
geht durch der Glieder angespannte Stille –
und hört im Herzen auf zu sein.`,
      },
      {
        title: 'Herbsttag',
        text: `Herr: es ist Zeit. Der Sommer war sehr groß.
Leg Deinen Schatten auf die Sonnenuhren
und auf den Fluren laß die Winde los.

Befiehl den letzten Früchten voll zu sein;
gieb ihnen noch zwei südlichere Tage
dränge sie zur Vollendung hin und jage
die letzte Süße in den schweren Wein.

Wer jetzt kein Haus hat baut sich keines mehr.
Wer jetzt allein ist wird es lange bleiben,
wird wachen, lesen, lange Briefe schreiben
und wird in den Alleen hin und her
unruhig wandern wenn die Blätter treiben.`,
      },
    ],
  },
  {
    name: 'morgenstern',
    title: 'Galgenlieder',
    author: 'Christian Morgenstern',
    short: 'Morgenstern',
    called: /galgenlied|lattenzaun|morgenstern|seufzer|lustig/i,
    cloth: '#b0935a',
    pieces: [
      {
        title: 'Der Lattenzaun',
        text: `Es war einmal ein Lattenzaun,
mit Zwischenraum, hindurchzuschaun.

Ein Architekt, der dieses sah,
stand eines Abends plötzlich da —

und nahm den Zwischenraum heraus
und baute draus ein großes Haus.

Der Zaun indessen stand ganz dumm,
mit Latten ohne was herum.

Ein Anblick gräßlich und gemein.
Drum zog ihn der Senat auch ein.

Der Architekt jedoch entfloh
nach Afri — od — Ameriko.`,
      },
      {
        title: 'Der Seufzer',
        text: `Ein Seufzer lief Schlittschuh auf nächtlichem Eis
und träumte von Liebe und Freude.
Es war an dem Stadtwall, und schneeweiß
glänzten die Stadtwallgebäude.

Der Seufzer dacht’ an ein Maidelein
und blieb erglühend stehen.
Da schmolz die Eisbahn unter ihm ein –
und er sank – und ward nimmer gesehen.`,
      },
    ],
  },
]
