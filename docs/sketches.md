# Three design sketches

Concept work of December 2026, to choose a direction before anything is polished. Not the product.

They are built for a **scenario, not for proven fact**: an assistant as the layer of the operating system, views made for
the moment, light glasses in daily life around 2036, surroundings that change themselves around 2056. Nobody can prove
that it comes this way.

One room, one camera and one story for all three. The person sits still and looks:

1. **Rest:** the room, and a small living presence.
2. **"Wie wird mein Tag?"** One thing grows that joins weather and appointments; rain falls on the one at 15:00.
3. **"Mach das etwas wärmer."** The gaze rests on the lamp, the control appears there, the light of the room changes.
4. **Unasked:** rain at three, better leave ten minutes earlier. First the consequence, then the way to the door.
5. **Back** into the room.

| | A Wesen | B Licht | C Materie |
|---|---|---|---|
| Presence | A being of shell, flesh and hoses on the table | A drop of water in the air | A knot in the table top that breathes |
| The day | A fan of skin with colour cells, as an octopus has | A stream of water, words as its shadows | The table swells into a landscape with cut year rings |
| The lamp | A limb reaches for it, its bud is the control | A bow of split light, a drop runs on it | The shade folds itself, the plaster breathes |
| The way | Glowing spores | Sun through moving water | The floor lifts as by a root, light in its seams |

## Start

`npm ci`, then `npm run dev`:

- A: <http://localhost:5173/?sketch=a>, B: `?sketch=b`, C: `?sketch=c`; the keys 1, 2 and 3 change between them.
- **Enter or a click** is the small gesture: it asks for the day at the start and confirms the warning later. The
  **pointer** is the gaze: on the lamp at the left, or at the left edge, it starts step 3. Speech is scripted.
- `&renderer=webgl` forces WebGL2.

## How it is made

- **Room:** `scripts/room/room.py` builds it in Blender and renders its light once from the eyes, day and lamp apart.
  In the browser these pictures lie on the real geometry. Light adds up, so the lamp can change colour and strength.
  The price: the person can turn the head but not walk; in a product the room would be the real one.
- **Being:** `scripts/room/wesen.py` sculpts its body from distance fields. Limbs and fan are rebuilt every frame.
- **Story:** `src/story/story.ts`. Everything on screen is a function of its time.
- **Clips:** `npm run film -- <address> <a|b|c> <folder> 0-13@24`, computed frame by frame, without a graphics card.
- `scripts/live.ts` plays a sketch with pointer and Enter on the real clock and prints errors.

To make the room again, with Python 3.13 and `bpy`, `numpy`, `pillow`, `scikit-image` and `OpenEXR`: download the assets
below as glTF 1k into `<assets>/<name>/`, textures as 2k jpg into `<assets>/tex/<name>_diff.jpg` and `_rough.jpg`, HDRIs
as 2k into `<assets>/hdri/`; run `room.py` for each look and layer, then `encode.py`.

## Frame time

Not measured on a graphics card: the server has none. In software, one frame of 1280 × 720 takes 0.3 to 2 s, which says
nothing about a real card. What can be counted:

- Shared: about 210,000 triangles with two or three texture reads for each pixel, one bloom pass. Cheap.
- A: 270,000 triangles for the body, and limbs and fan rebuilt on the processor every frame (about 9,000 points).
- B: the lightest geometry; the water, cloud and moving light cost a little in the shader where they are seen.
- C: the dearest. The height of the table is computed up to ten times for each of its pixels, for slope and shadow, and
  once for each of its 100,000 corners. A height map drawn once per frame would take most of that away.

## Sources and licences

- **Own work:** the room, table, lamp, window, door, curtains and prints, the being, all shaders and motion.
- **[Poly Haven](https://polyhaven.com), CC0** (may be shipped, no attribution needed), seen in the rendered pictures and
  the geometry in `public/room/`:
  - Models: modern_arm_chair_01, mid_century_lounge_chair, throw_pillows_01, modern_wooden_cabinet, potted_plant_01,
    potted_plant_04, ceramic_vase_03, hanging_picture_frame_01, hanging_picture_frame_02, book_encyclopedia_set_01,
    jug_01, wooden_bowl_01, wicker_basket_01, Ukulele_01, wooden_stool_01.
  - Textures: clay_plaster, dark_planks, wood_floor, plank_flooring_02, natural_walnut_veneer, oak_veneer_01.
  - HDRIs (light and view outside): evening_road_01, tree_lined_driveway, suburban_field_01.
- **Fonts, SIL Open Font License 1.1**, from the `@fontsource` packages: Newsreader (A), Hanken Grotesk (B), Marcellus (C).
