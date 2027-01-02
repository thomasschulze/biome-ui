# Three design sketches

Concept work of December 2026, to choose a direction before anything is polished. Not the product.

They are built for a **scenario, not for proven fact**: an assistant as the layer of the operating system, views made for
the moment, light glasses in daily life around 2036, surroundings that change themselves around 2056. Nobody can prove
that it comes this way.

**Chosen: B Licht.** It has since been rebuilt, see below. A and C stay as they were.

One room, one camera and one story for all three. The person sits still and looks:

1. **Rest:** the room, and a small living presence.
2. **"Wie wird mein Tag?"** One thing grows that joins weather and appointments; rain falls on the one at 15:00.
3. **"Mach das etwas wärmer."** The gaze rests on the lamp, the control appears there, the light of the room changes.
4. **Unasked:** rain at three, better leave ten minutes earlier. First the consequence, then the way to the door.
5. **Back** into the room.

| | A Wesen | B Licht | C Materie |
|---|---|---|---|
| Presence | A being of shell, flesh and hoses on the table | Living light on the wall, as sun thrown back by water | A knot in the table top that breathes |
| The day | A fan of skin with colour cells, as an octopus has | A stream of clear water in the sun, words as shadows | The table swells into a landscape with cut year rings |
| The lamp | A limb reaches for it, its bud is the control | The light of the lamp opens to an arc and closes again | The shade folds itself, the plaster breathes |
| The way | Glowing spores | Sun through moving water | The floor lifts as by a root, light in its seams |

## Start

`npm ci`, then `npm run dev` and open <http://localhost:5173/>. That is B; `?sketch=a` and `?sketch=c` show the others.
Frame times count only in the built version: `npm run build`, then `npm run preview` and <http://localhost:4173/>.

B by hand, in any order:

- **Pointer** = gaze. Rest it on the lamp to get there, move it away to leave.
- **Typing** = speech: the words lie in the room while they are typed, Enter ends the sentence. It understands questions about
  the day ("Wie wird mein Tag?"), the weather ("Wie wird das Wetter?", "Regen", "Fenster", "draußen") and "wärmer" or
  "kühler". There is no AI behind it, it looks for these words.
- **The window:** ask for the weather or rest the gaze on the panes. The day passes outside once by itself and comes back to
  now. Move the gaze along the panes to choose the hour, left is now, right is evening. Look away, or Escape, to leave; after
  Escape the gaze has to leave the panes before it opens them again.
- After the advice, look from one sentence to the other: at "Um 14:30" the rain is on the way, at "Geh um 14:20" it draws
  aside.
- **The books** on the sideboard read aloud: rest the gaze on them, and light gathers on the spines. Four of the twenty hold a
  text; the nearest one comes forward and its title appears above it. Click or Enter opens it, or say "Lies mir etwas vor",
  "Lies mir eine Geschichte vor" or a title. While it reads, click, Enter, "Pause" or "Stopp" halt it, the same or "weiter"
  go on, Escape closes the book. Looking to the edge of the picture turns the light down, the voice goes on. Without a mouse:
  the arrow keys go from book to book.
- **Click**, or **Enter** without words = the small gesture: ask at rest, warmer at the lamp, yes to the advice.
- **Escape** = everything flows back.
- The line at the foot shows the time from picture to picture, the time of the graphics card where the browser tells it, and
  the quality. "Automatisch" starts at the top and goes a level down after three slow seconds. `&quality=high|medium|low` sets
  it, `&renderer=webgl` forces WebGL2.

A and C still play a script: Enter or a click is the gesture, the pointer at the left edge the gaze on the lamp.

## B Licht, as rebuilt

- **Water** (`src/licht/water.ts`, `Stream.tsx`): a distance field that a ray finds in the shader. The light is bent on the way
  in and out and meets the real table, wall or floor behind. Its refraction is 1.24 instead of 1.33, so more of the room
  stays recognisable, and the light that comes out is turned partly back for the same reason, more so in the lamp view, where the stream is out of focus. Fine waves live
  only in the slope of its skin, not in its shape.
- **Rain** (`weather.ts`, `Shower.tsx`): each drop is simulated on the processor. It is born in the cloud, falls freely with
  the wind, and lands on the stream or the table; rings, crown, droplets and the wet spot follow from that landing, so no
  drop ends in the air. When the cloud is drawn aside, the rain in the air trails behind it. What is seen is the way a drop
  takes while the shutter is open (1/48 s), never thinner than a pixel but fainter instead. The cloud is a small volume
  through which the light is followed. Made brighter than true: the threads, as real ones of this size would hardly be seen.
  `surface.ts` repeats the curves of the stream for the processor: change both together.
- **The window** (`hours.ts`, `Window.tsx`, `clouds.ts`, `written.ts`, `look.ts`): the weather is invented and stands in one
  list, `TODAY` in `hours.ts` (hour, clouds, rain, degrees); the first entry is now. Everything else follows from it: water
  left on the pane, curtains of rain seen before the shower is here, sun and grey light in the room, the words.
  The land is a photograph without its sky, with the distance of everything beside it, so that sun, the shadows of clouds and
  rain can be laid between eye and land. The clouds are a layer that light is followed through, drawn into a small picture:
  each frame while the window is in use, rarely at rest. Drops on the pane bend the view as small lenses. It is shown 1.3 times
  smaller than true, so that more land fits into the window.
  Not true to nature: the sun moves only a little to the right between morning and evening, so that it stays in the window,
  and the patches of the evening sun on the table do not wander, as their light is rendered once. They change place while
  clouds cover the sun.
- **Light on the table:** follows the same curve and thickness as the water. The bright net comes from the slope of small
  waves: where neighbouring rays meet, it is bright.
- **Director** (`director.ts`): film and hand use the same acts. Everything grows and flows back in its own time and can turn
  round at any moment.
- **Books** (`src/licht/books/`, `src/room/shelf.ts`): see below.
- **Checks:** `node scripts/books.ts <address> <folder> <record|marks|plain|none> <hand|speech|all>` has it read aloud, from the
  recordings or with a stand-in for the browser's voice. `node scripts/hand.ts <address> <folder>` uses it as a person would and prints what is there;
  `node scripts/window.ts <address> <folder> <ask|look|back>` does so with the window.
  They run on WebGPU and fail on any error in the console, also when a shader is refused. Clips and stills come from WebGL, which
  forgives more: a good picture there proves nothing for WebGPU.

## The books that read aloud

- **The row:** `scripts/room/books.py` renders sideboard and wall again, at 62 pixels for a degree instead of 19, and the row apart
  from them. What stands in the row casts its shadow there without being seen, so behind a book that moves there is a dark gap
  and no old picture. 16 volumes keep their rendered light; four books are our own, drawn in the browser in the light that
  falls on a white ball in front of the row. The shadow of the open book is rendered too. `encode_books.py` makes the files for
  the browser. The row stands 5 cm further right than before, to leave room for the words. If the window, the light or the
  sideboard in `room.py` changes, these pictures have to be made again. There is one for each weather of the window,
  blended as the pictures of the room are, so that book and row stand in the weather outside. WebGPU lets a shader read 16 pictures and no
  more, so the six of the sideboard share two files (`SHARED` in `shelf.ts`); with them the room reads 16: one more would leave it empty.
- **Where it is computed:** only triangles that may reach into the picture of the sideboard carry the sharper picture and the light of
  the books (`part` of `Room.tsx`, `onShelf` in `shelf.ts`); the rest of the room costs what it did without them.
- **The book as a body** (`src/licht/books/pose.ts`): everything is drawn in the plane across the book and pulled up to its
  height. Boards turn on their joints, the back is round and lies down as the book opens, leaves keep their length, rise steeply out of the
  fold and bend over, and so the cut slants as on a real open book. Eight leaves fall one after the other: the edge that is picked up leads,
  then the air holds it back. Every moment follows from how far the book is on its way (`WAY`, 5.2 s, and 3.9 s back), so it can turn round
  anywhere. In the same plane each corner counts how much sky and how much of the warm light the other leaves leave it.
- **The way:** it tips out at the head of its spine, is drawn out, turns and leans on the row with its foot on the board, 18 degrees
  from upright; then the cover opens. Flat on the board it could not be read: from the eyes that is a view of 12 degrees. The
  gap in the row stays. The eyes go close to the book while it opens and draw back when it begins to read.
- **Light on it:** the room's own, as measured on the white ball, and the assistant's warm light from beside the lamp, which rests on the line
  that is read. The pages have no light of their own. The sun from the window does not reach this place, as the sill is above it.
- **The pages** (`pages.ts`) are set for the book that is open, 4.3 to 5.4 mm type on a page of 13 to 14 cm, which is larger than in most
  books, so that it can be read from 3.5 m. What is read stands there; at the end of a page a leaf turns.
- **The words** are light on the wall under the sill. White on a bright wall cannot be read, so the room steps back first.
  Measured in the stills at 1280 x 720: 5.7:1 to 6.6:1 against the wall around the letters. When the eyes are away it is less, on purpose.
- **The voice** is recorded: one file for each book in `public/voice/`, and in `times.json` the second at which each word begins.
  `record.ts` plays it, and the word that shines is read off the place where the sound is, so the two cannot drift apart.
  After a pause it goes on from the start of the line. How it was made: see "The recorded voice" below.
- **Without a recording** (a text whose words have changed, a browser that cannot play Opus) `voice.ts` reads with the browser's
  `speechSynthesis`: a German voice of this computer first, natural sounding ones before others, then one of a service. The words
  follow its `boundary` events; if there are none, the time is estimated and corrected after each sentence. Without a German
  voice the words run silently and the room says so. This was only ever tried with a stand-in, as the server has no voice.
- Where less motion is asked for, the book does not fly but dissolves and is there again, open.

What reading with the browser's voice rests on:

- The list of voices may be empty at first ([specification](https://webaudio.github.io/web-speech-api/), `getVoices()`), and
  `voiceschanged` tells when it has changed ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/voiceschanged_event)).
  Here it is asked again before each sentence.
- `localService` is false for voices of a remote service, which may cost time and bandwidth (same specification).
- `charIndex` need not lie exactly on the border of a word (same specification), and on Android the `boundary` event does not fire as
  expected ([MDN compatibility data](https://github.com/mdn/browser-compat-data/blob/main/api/SpeechSynthesisUtterance.json)).
- On Android `pause()` ends the utterance ([MDN compatibility data](https://github.com/mdn/browser-compat-data/blob/main/api/SpeechSynthesis.json)).
  So a pause here ends it everywhere, and reading goes on from the start of the line.
- Chrome stops long utterances after about 15 seconds on some systems ([caniuse, note 2](https://caniuse.com/speech-synthesis), Chrome
  issue 679437). So no utterance is longer than 120 characters.
- Chrome speaks only once the page has been used ([source](https://chromium.googlesource.com/chromium/src/+/main/third_party/blink/renderer/modules/speech/speech_synthesis.cc),
  `IsAllowedToStartByAutoplay`). Click and Enter count as that.

### Texts

Free of rights in Germany, as each author has been dead for more than 70 years. Wording and old spelling as on Wikisource, read on
1 January 2027; line numbers and notes left out.

| Book | Author, year of death | Edition |
|---|---|---|
| [Mondnacht](https://de.wikisource.org/wiki/Mondnacht), [Sehnsucht](https://de.wikisource.org/wiki/Sehnsucht_(Eichendorff_II)) | Joseph von Eichendorff, 1857 | Sämmtliche Werke, vol. 1, 2nd ed., Voigt & Günther, Leipzig 1864 |
| [Die Sternthaler](https://de.wikisource.org/wiki/Die_Sternthaler_(1857)) | Jacob Grimm, 1863, and Wilhelm Grimm, 1859 | Kinder- und Haus-Märchen, vol. 2, 7th ed., Dieterich, Göttingen 1857, p. 285 |
| [Der Panther](https://de.wikisource.org/wiki/Der_Panther) | Rainer Maria Rilke, 1926 | Neue Gedichte, Insel-Verlag, Leipzig 1907, p. 37 |
| [Herbsttag](https://de.wikisource.org/wiki/Herbsttag) | Rainer Maria Rilke, 1926 | Das Buch der Bilder, 2nd ed., Axel Junker, Berlin 1906, p. 48 |
| [Der Lattenzaun](https://de.wikisource.org/wiki/Der_Lattenzaun), [Der Seufzer](https://de.wikisource.org/wiki/Der_Seufzer) | Christian Morgenstern, 1914 | Alle Galgenlieder, Bruno Cassirer, Berlin 1932, in the reprint of Diogenes, Zürich 1981, p. 54 and 33 |

### The recorded voice

A woman's voice that [VoxCPM2](https://huggingface.co/openbmb/VoxCPM2) invented from a description in words; the owner chose it
out of five on 1 January 2027. It is no real person's voice. `scripts/voice/voice.flac` is the first thing it said, and the sample
all recordings take after. To record again, for instance after a text has changed:

1. Python 3.12 with `voxcpm`, `torch` (2.16, for the processor), `faster-whisper`, `transformers`, `pyloudnorm`, `imageio-ffmpeg` and
   `soundfile`, and the models named below, each in a folder of its own. `alike.py` needs `qwen-tts` in an environment of its own.
2. `node scripts/voice/texts.ts > <folder>/texts.json` cuts the texts into 23 pieces, with today's spelling for the voice, and
   another one for words it reads wrongly: it takes an opening "Die" for the English word.
3. `say.py` speaks them (about ten seconds of work for a second of sound on six cores). Another seed gives another take.
4. `check.py` writes down what a recogniser hears without knowing the text, and what sounds after the last word; `words.py`
   finds when each word begins and hears it once more by letters; `alike.py` compares the voice of each piece with the sample.
5. `join.py` takes the best takes, gives all the same loudness, makes rests at verses and stanzas long enough, and writes the files.
   `final.py` hears those files again and holds the word times against them.

Measured on the finished files of 1 January 2027:

- Six minutes of sound in four files, 1.40 MB, mono Opus at 32 kbit/s, -18 LUFS. Every piece is one of two to five takes, or the first
  where that was clean; the title "Mondnacht" comes from another take than its poem.
- **Voice:** the pieces lie at 155 to 178 Hz in the middle, the sample at 171. Likeness to the sample, with the middle of other voices taken off: 0.64 to 0.79;
  voices of other people and models reach -0.37 to 0.46. Another voice made from the same description reaches 0.79, so the measure does not
  tell those two apart.
- **Words:** two recognisers, one that guesses words and one that only hears letters, found none left out, doubled or added, and
  nothing that sounds after the last word. Whisper skips the title "Die Sterntaler", the other one hears it. No person has listened to it all yet.
- **Word times:** all 768 are there and rise. After each of the 135 rests of 0.2 s or more the word begins with the sound, within 0.08 s. Against
  Whisper's own times half are within 0.08 s and nine of ten within 0.17 s; where they are further apart, Whisper counts the rest to the word.

## How it is made

- **Room:** `scripts/room/room.py` builds it in Blender and renders its light once from the eyes, day and lamp apart.
  In the browser these pictures lie on the real geometry. Light adds up, so the lamp can change colour and strength. For the weather B has two more: a
  grey day (`overcast`) and the low sun alone (`evening`), together 53 kB, blended with the sunny day.
  The price: the person can turn the head but not walk; in a product the room would be the real one.
- **Being:** `scripts/room/wesen.py` sculpts its body from distance fields. Limbs and fan are rebuilt every frame.
- **Story:** `src/story/story.ts`. Everything on screen is a function of its time.
- **Clips:** `npm run film -- <address> <a|b|c> <folder> 0-20@24` (A and C: `0-13@24`), computed frame by frame, without a graphics card.
- The rain close up: a last argument such as `'act=rain&view=8,-13,16,1.9'` after width, height and part plays steady
  rain and holds the view (yaw, pitch, field of view, sharp at); `act=shower` lets it come, part and return; `act=window`
  lets the day pass outside.
- `scripts/live.ts` plays A or C with pointer and Enter on the real clock and prints errors.

To make the room again, with Python 3.13 and `bpy`, `numpy`, `pillow`, `scikit-image` and `OpenEXR`: download the assets
below as glTF 1k into `<assets>/<name>/`, textures as 2k jpg into `<assets>/tex/<name>_diff.jpg` and `_rough.jpg`, HDRIs
as 2k into `<assets>/hdri/`; run `room.py` for each look and layer, then `encode.py`. The layer `geometry` writes
`room.bin`. The layers `overcast` (1160 wide, 96 samples) and `evening` (1740, 64) are only for B; `land.py` cuts the view
outside from the 16k `.hdr` of small_rural_road. For B `room.bin` goes to `public/room/room_b.bin`, as its furniture was set right later. Two things in B are our own:
`guitar.py` builds the guitar, `cushions.py` makes the cushions from cloth and puts them into the armchair (`cushions.npz`, which
`room.py` reads; its two fabrics also need `_nor.jpg`).

## Frame time

Not measured on a graphics card: the server has none. In software, one frame of 1280 × 720 takes 0.3 to 2 s, which says
nothing about a real card. What can be counted:

- Shared: about 210,000 triangles with two or three texture reads for each pixel, one bloom pass. Cheap.
- A: 270,000 triangles for the body, and limbs and fan rebuilt on the processor every frame (about 9,000 points).
- B: the water is the dearest part, up to 26 steps of a ray for each pixel in its box, then the depth of field and the beam
  of sun (14 steps for each pixel). "Mittel" leaves out the depth of field and shortens both rays, "Niedrig" also leaves out
  beam and dust and draws fewer pixels.
  The rain of drops costs about what the one of strokes did: in software at 640 × 360, old and new in turn, 1143 and 1129 ms
  for "Hoch", 993 and 929 for "Mittel", 416 and 397 for "Niedrig". Not measured on a graphics card.
  The books that open as bodies (`act=books`, software, 640 x 360, in turn, busy computer, milliseconds for each picture). Before is the book
  as a folded card (043ebd0), without the window; the second number leaves the window out too, so that the book is seen alone:

  | | At rest, before | After | Opening, before | After | Reading, before | After |
  |---|---|---|---|---|---|---|
  | Hoch | 283 | 301 | 245 | 292 | 238 | 275 |
  | Mittel | 232 | 240 | 191 | 253 | 193 | |
  | Niedrig | 110 | | 116 | 159 | 125 | |

  With everything in it, at rest: "Hoch" 505 ms and 503 without any books, "Niedrig" 117 and 104. In these films the clouds of the window are
  drawn anew all the time, about 160 to 200 ms for "Hoch"; in the hand that is so only while the eyes are at the window.
  The window, in software at 640 × 360, before and after it, in turn, milliseconds for each picture (the computer was also
  used by others, so about a tenth is noise):

  | | At rest, before | At rest, after | The day on the table, before | After | The window in the rain |
  |---|---|---|---|---|---|
  | Hoch | 1008 | 979 | 932 | 946 and 1062 | 968 |
  | Mittel | 525 | 586 | | | 485 |
  | Niedrig | 90 | 100 | | | 99 |

- C: the dearest. The height of the table is computed up to ten times for each of its pixels, for slope and shadow, and
  once for each of its 100,000 corners. A height map drawn once per frame would take most of that away.

## Sources and licences

- **Own work:** the four books that open, the room, table, lamp, window, door, curtains and prints, guitar and cushions of B, the being, all shaders and motion.
- **[Poly Haven](https://polyhaven.com), CC0** (may be shipped, no attribution needed), seen in the rendered pictures and
  the geometry in `public/room/`:
  - Models: modern_arm_chair_01, mid_century_lounge_chair, throw_pillows_01, modern_wooden_cabinet, potted_plant_01,
    potted_plant_04, ceramic_vase_03, hanging_picture_frame_01, hanging_picture_frame_02, book_encyclopedia_set_01,
    jug_01, wooden_bowl_01, wicker_basket_01, Ukulele_01, wooden_stool_01. Of these, throw_pillows_01, ceramic_vase_03,
    wicker_basket_01 and Ukulele_01 are only in A and C.
  - Textures: clay_plaster, white_plaster_02, dark_planks, wood_floor, plank_flooring_02, natural_walnut_veneer, oak_veneer_01;
    for the cushions of B rough_linen and poly_wool_herringbone.
  - HDRIs (light and view outside): evening_road_01, tree_lined_driveway, suburban_field_01; for the land outside the window of
    B small_rural_road by Andreas Mischok.
- **Rain, ideas and numbers, no code taken:** Garg and Nayar, *Photorealistic rendering of rain streaks* (2006, threads of
  uneven brightness from trembling drops) and *Photometric model of a rain drop* (2004, a drop gathers light from a wide
  angle); Marshall and Palmer (1948, many small drops, few large); Atlas and others (1973, fall speed by size); Rayleigh's
  formula for how fast a drop trembles; Schneider and Vos, *Real-time volumetric cloudscapes of Horizon Zero Dawn* (2015,
  noise for the cloud, and for the sky outside the window); Ulichney, *The void-and-cluster method for dither array
  generation* (1993, grain of the cloud); Yarin, *Drop impact dynamics* (2006, crown and jet).
- **The open book, seen in photographs, nothing taken from them:** [Antique book page turning](https://commons.wikimedia.org/wiki/File:Antique_book_page_turning.jpg)
  (CC0) for a leaf that stands up out of an old block, and the series "Book 06394" to "Book 06490" by Nevit Dilmen in
  [Turning pages](https://commons.wikimedia.org/wiki/Category:Turning_pages) (CC BY-SA 3.0) for the steep curve into the fold, the stepped
  cut, leaves that bend as they fall and glow against the light.
- **The voice of the books:** made with [VoxCPM2](https://huggingface.co/openbmb/VoxCPM2), code and weights Apache 2.0, which
  allows use in a product; its makers ask that such speech be marked as made by a machine. Only for checking, nothing of them is shipped: [Whisper medium](https://huggingface.co/Systran/faster-whisper-medium) (MIT),
  [wav2vec2-large-xlsr-53-german-cv13](https://huggingface.co/oliverguhr/wav2vec2-large-xlsr-53-german-cv13) (Apache 2.0),
  [Qwen3-TTS Base](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base) (Apache 2.0).
- **Fonts, SIL Open Font License 1.1**, from the `@fontsource` packages: Newsreader (A), Hanken Grotesk (B), Marcellus (C).
