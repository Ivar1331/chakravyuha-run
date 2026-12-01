# Chakravyuha Run 🛡️🌀

A 3D running adventure for kids, in **English, हिन्दी and ଓଡ଼ିଆ**, made for **KiddyMaitri**.
Abhimanyu runs through the seven worlds of the Chakravyuha with a shadow demon at his heels. He leaps, slides, shoots arrows and answers the guardians' questions to break free.

## How it plays

- **Opening screen:** a live 3D scene. Abhimanyu stands before a giant stone guardian in the jungle ruins.
  - Choose Easy, Medium or Hard, then press **Play**.
  - The 🏆 button opens the scoreboard.
- **The run:** Abhimanyu runs by himself, faster and faster.

  | Move | Touch | Keys |
  |---|---|---|
  | Change lane | swipe ← → | ← → or A D |
  | Jump (over logs and gaps) | swipe ↑ | ↑, W or Space |
  | Vault (over a low wall) | swipe ↑ just before the wall | same as jump |
  | Slide (under arches) | swipe ↓ | ↓ or S |
  | Shoot an arrow at a shadow totem | tap the screen or 🏹 | F or Enter |
  | Divine Power | ✨ button (when full) | E |

- **Wall-run:** at a wide chasm, keep to the side with the glowing wall and Abhimanyu runs along it.
- **Treasures:**
  - 🪙 coins give points.
  - 💎 gems fill the Divine Power.
  - 🪷 lotuses add 3 seconds.
- **Divine Power:** right answers and gems fill the ring around ✨. When it is full, tap it for 7 seconds of:
  - a golden shield (obstacles shatter),
  - a coin magnet,
  - an inhuman sprint with golden after-images.
- **Answer gates:**
  - Time slows down and a question appears: maths, riddles or stories of ancient India.
  - Three glowing gates across the three lanes show three answers. Run into the right one.
  - A right answer adds time, points and power. A wrong one costs time and brings the demon closer.
  - Worlds 1–3 have 2 gates; worlds 4–7 have 3.
- **The shadow demon:** bumps and wrong answers bring it closer (the Shadow meter).
  - If it catches Abhimanyu, or he falls into a chasm, he loses one of his 3 lives and rises again in a burst of gold.
- **The guardian:** each world ends at a giant stone guardian.
  - His eyes awaken and he asks a final question.
  - A right answer opens a portal of light to the next world.
  - A wrong answer means a new question further on.
- **One clock** for the whole game. Reach the 7th world's portal to win; the time left becomes bonus points.
- Each new obstacle shows a hint the first time it appears, with a moment of slow motion.

## The seven worlds

1. Jungle Ruins
2. River Gorge (water channels, waterfalls)
3. Desert Fort (sandstone, banners)
4. Ring of Fire (black rock with glowing lava)
5. Golden Temple (gold stone, oil lamps, petals)
6. Misty Night (moonlight, torches, fireflies)
7. Celestial Ring (marble path with glowing lines, floating rocks, stars)

## Files

```
index.html               page, menus and HUD
css/base.css             shared KiddyMaitri look (fonts, buttons, bubbles, Tolo)
css/style.css, run2.css  this game's look
js/i18n.js               all words, worlds, guardians and puzzles (EN / HI / OR)
js/game.js               the game (an ES module; built from the parts in c2parts/)
js/vendor/               three.js r149 module + GLTFLoader, SkeletonUtils, meshopt decoder (MIT)
assets/models/           hero, cliffs, statue, ruins, plants (.glb, meshopt-compressed)
                         + .glb.b64.txt copies for hosts that cannot serve .glb files
assets/tex/              ground textures for the seven worlds
assets/fonts/            Baloo 2 / Baloo Bhaina 2
tools/check-content.js   checks that every word and puzzle has all 3 languages
```

The 3D models were made in Blender:
- the hero, with his armour, bow and animations;
- the stone kit (cliffs, guardian statue, temple tower, pillars, rocks, trees).

The extra moves (slide, running jump, vault, bow shot, Divine Power, caught) are posed in code from the hero's skeleton.

## Checks

```
node tools/check-content.js     # every word in 3 languages
```

Add `?test` to the address for test hooks (`window.__c`).
