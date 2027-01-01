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
- **Checks:** `node scripts/hand.ts <address> <folder>` uses it as a person would and prints what is there;
  `node scripts/window.ts <address> <folder> <ask|look|back>` does so with the window.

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

- **Own work:** the room, table, lamp, window, door, curtains and prints, guitar and cushions of B, the being, all shaders and motion.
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
- **Fonts, SIL Open Font License 1.1**, from the `@fontsource` packages: Newsreader (A), Hanken Grotesk (B), Marcellus (C).
