# Dream world: project notes

A first-person 3D birthday world (Three.js 0.160.0 from the jsDelivr CDN), hosted on GitHub Pages.
Full spec and download list: the "Dream world birthday gift: final spec and downloads" doc.

## Status

| Session | Part | State |
| --- | --- | --- |
| 1 | Engine, start button, music, jump, hilltop with 6 doors, path, main door, keys | Done |
| 2 | Dense land below the hill | Done |
| 3 | Café | Done |
| 4 | Museum | Done |
| 5 | Mandir | Done |
| 6 | Cinema | Done |
| 7 | Wishing tree (with the swing) | Done (built early, needed no downloads) |
| 8 | Club | Done, with the dance |
| 9 | Balcony and finale | Done |

## Files

- `index.html`: the page, the overlays (loading, start button, pause, viewer, letter) and the import map.
- `content.js`: everything Suhani edits: start button text, music per world, door notes, photos + notes, the letter.
- `js/settings.js`: look and speed settings, and the `ROOMS` list (the six doors, in ring order).
- `js/main.js`: the engine. Renderer and post effects (bloom, colour grade), music, walking + jump, obstacles,
  using things (raycast from the centre dot), keys, loading screen, world switching, photo/note/letter viewer.
- `js/worlds/hill.js`: the hill world (sky photo, haze, terrain, lakes, bridges, grass, doors, path, main door).
- `js/worlds/land.js`: the land below the hill (see below). Models in `models/*.glb`, credits in `CREDITS.txt`.
- `js/worlds/tree.js`: the wishing tree (dusk sky shader, procedural tree and leaves, photos + floating notes,
  swing, lanterns, string lights, butterflies, fireflies). Settings in `TREE` at the top.
- `js/worlds/cafe.js`: the café (room, counter, stairs, nook, photo spots, people's routines, sunbeams). `cafe-parts.js`: its textures and
  furniture. `cafe-people.js`: the misty people (reuse for the museum, mandir, cinema and club). `cafe-sound.js`: small spot sounds.
- `js/worlds/placeholder.js`: placeholder rooms and balcony, plus the shared `makeKey()` and `makeExitDoor()`.
- `textures/`: sky photo and photo-scanned textures (Poly Haven, CC0).

## How a world plugs in

Add a builder to `BUILDERS` in `js/main.js`, e.g. `cafe: ctx => createCafe(ctx)`. The builder may be async and
returns:

```
{ name, scene, exposure, usables, obstacles,
  spawn(from) -> { x, z, yaw },     // yaw 0 looks towards -z
  groundY(x, z) -> floor height,
  clamp(p),                         // keep the camera position p inside the world
  update(t, dt) }
```

- `usables`: meshes with `userData = { hint: () => text, use: () => {}, range }`.
- `obstacles`: `[x, z, radius]` circles you can't walk through.
- `ctx` gives: `renderer, camera, keys (Set), rooms, content, progress(frac, label), goTo(name), flash(msg),
  showPhoto(src, note), showNote(text), showLetter(), takeKey(roomId)`.
- Use `makeKey(ctx, roomId, usables, animated)` for the glowing key and `makeExitDoor(ctx, usables)` for the way back.
- More optional hooks: `enter()` and `leave()` run as you arrive in and leave a world. `obstacles` may be a getter (the café swaps lists per floor).
- `ctx.audio` (the AudioContext), `ctx.toggleMusic()` (pause/play the song), `ctx.walking()` (a movement key is held).
- Optional hooks: `overrideMove(dt)` (return true to move the camera yourself, e.g. the swing), `onUse()` and
  `onJump()` (return true to consume the click/E or Space). `ctx.setPrompt(text)` shows the pill button at the
  bottom; `ctx.launch(vx, vy, vz)` throws the player from the camera's position (jumping off the swing).
- Worlds are built once and cached. Music for a world comes from `CONTENT.music[name]` automatically.

## Decisions so far

- Start button text is exactly Suhani's: "coz idk how to make music play without a button being pressed lol".
- Eye height 1.85 m, field of view 65°, Space jump (about 0.55 m), Shift runs.
- No floating structures, no upside-down city, no rocks on the hill.
- Doors: stone arched frames, coloured plank doors, name above, a paper note on each (from `content.js`).
  A small gold ring floats above a door once its key is found.
- Main door: end of the stone path at z = -36, by the cliff, with lanterns and three flower arches on the way.
  Six keyholes light up gold; with all six, the first click starts Suhani's scene (`hill-door.js`); then it opens and you walk through to the balcony.
- Music: Web Audio buffer loop (no gap), 2.2 s linear fades, one track at a time. A missing file logs a warning
  and plays silence.
- The site must be opened through GitHub Pages or a local server (not by double-clicking) because it loads files.

## Wishing tree decisions

- Photos: up to 15 from `CONTENT.photos.tree`, hung around the trunk at 4.7 m, centre 1.72 m high, facing out.
  With no photos listed, 10 "your photo here" placeholders show. Photos fit without stretching.
- Each note floats 0.62 m to the side of its photo along the circle, so notes never overlap.
- Swing at 215° around the trunk, rope 3.85 m. Ride: amplitude rises to a ~60° peak and holds.
  Jump off (click, E or Space): distance grows with the swing's power and current height.

## The land below (session 2)

- Everything is placed by `js/worlds/land.js` from the map at its top: `FAIR`, `LIGHTHOUSE`, `VILLAGES`, `WINDMILLS`,
  and `trackR()` (the train loop). The hill is at 0,0 and you first face -z. `S = 2.3` makes everything larger than life.
- Villages: houses assembled from the Medieval Village MegaKit pieces (walls, windows, doors, shutters, roofs, gables,
  chimneys, vines), drawn as instanced meshes; pastel wall and roof tints. Carts, crates, fences, bushes, 3D trees.
- Windmills (animated sails) with the miller's cottage and coop, in patchworks of tulip and lavender fields.
- Fields (wheat with hay bales, sunflower, plowed, green, tulips) are draped over the ground.
- Train: a loop of track around the hill (gravel, rails, sleepers), engine + 5 carriages with steam puffs.
- Fair: Ferris wheel (cabins split from the model so they hang level as it turns, glowing bulbs) + striped tents.
- Lighthouse on its rock in the big lake; 5 ships sailing loops on the lakes.
- 15 hot-air balloons, mostly in front of you, a few close by; burners flicker on now and then.
- Forests: up to 38,000 far trees as cut-outs baked at load time from the 3D tree models (same light as the scene),
  plus ~420 full 3D trees near villages. Birds circle the hill. Cloud shadows drift over the land (in `dreamFog()`).
- Speed knobs in `settings.js`: `forestTrees`, `nearTrees`, `balloons`, `birds`. About 5M triangles on screen.
- Models were trimmed and compressed with gltf-transform (textures to WebP, 256–1024 px).
- Wishing tree fix: photos sway on a child group, so none flip upside down any more.

## The museum (session 4)

- Look (Suhani's reference photo): long slate-blue gallery, pale vault with half-round windows, salon walls of gold frames, polished stone floor.
- `js/worlds/museum.js`. Great hall 16 x 42 m, T. rex on a roped plinth in the middle, key in the north alcove under stained glass.
  East room = fossils (triceratops dig, two fossil walls), west room = sculptures. Side rooms are only drawn when you're near their doors (`zoned()`).
- Photos: `CONTENT.photos.museum`, 20 spots: 1 special, 12 hall, 4 sculpture, 3 fossil; optional `where`. Unused spots get a painting instead.
  T. rex sign: `CONTENT.museum.sign`. The filler paintings are drawn in code (`PAINTERS`); no invented portraits (they looked odd).
- The triceratops model is meant to lie on its side (Smithsonian "death pose"), so it's shown as a dig.
- Shiny floor = `Reflector` with a blur, `SETTINGS.reflections` turns it off. About 1.3M triangles.
- `new Person(scene, kind, look, { body, rim, sun, solid })` sets the light people stand in: pale blue mist here, warm brown silhouettes in the café.

## Café restyle (session 4)

- Suhani asked for less black and white, more sun, plants and vines, silhouettes sipping. Now pale oak, white plaster, sage and olive paint,
  whitewashed brick (`wash()`), two blossom trees whose branches cover the ceiling (cream to rose), ivy, baskets, bell lamps. Keep worlds distinct.
- `js/worlds/greenery.js`: blossoms, leaves, `climb()` for vines on a wall, `hang()` for strands. Reuse for the mandir garlands.
- Never keep glTF `transmission` on a material: it makes three.js draw the whole room twice. `fromModel()` removes it.

## The café (session 3)

- Photos: `CONTENT.photos.cafe` = `{ photo, note, where }`, 11 spots: 5 menus, 5 wall frames, 1 fireplace. Without `where` they fill in that order.
  Empty list = samples everywhere; otherwise unused spots stay hidden. Board texts: `CONTENT.cafe.easel` and `.special`. Song: `CONTENT.music.cafe`.
- Every world's song now fades out as you leave and the next fades in when you arrive (not while the loading screen is up).
- Models: `models/cafe.glb` holds all Poly Haven furniture as nodes `m_<asset name>`; `fromModel()` picks them. The cart also stands by the counter.
  gallinera_table is really a low chest, so it is the fireside table. marble_01 is stone tiles, so it is the entrance floor. WoodenChair_01 is a tall
  gothic chair, so there is one upstairs. Bentwood chairs, marble tables, armchairs, espresso machine, ferns and olive trees are made in code.
- The spiral stair and the reading nook both asked for the south-west corner: the stair has the corner, the nook sits just north of it.
- Stairs: height is worked out from the angle around the pole (`STAIR`, `floorAt`); `fy` is the floor you're on. You can only step on or off where floors meet.
- Sun: one directional light with a shadow map drawn once. Sunbeams are slanted boxes added up in a shader (strength: `.085` in `sunbeam()`).
- People: one smooth body per look, moved by joint targets in `acts`. The queue renews every 45-70 s. They fade when you come close.
- Click an armchair or window seat to sit, walk to stand. The record player pauses the song. The cat purrs.
- No chatter sound yet (Suhani skipped the download). To add one: `CONTENT.cafe.ambience = 'sounds/file.mp3'`.
- About 2M triangles on screen.

## The mandir (session 5)

- Suhani's brief: like her two reference photos (open stone courtyard with carved pillars, gopuram above; idol under a gold arch with garlands and lamps).
  Durga Maa (her own model choice). No people, no pandit. Notes are ENGRAVED beside each photo, never floating. Must be very readable and not jarring.
- `js/worlds/mandir.js`: courtyard, halls, shrine, flowers, prasad, wish, sky, birds. `js/worlds/gopuram.js`: the tower, plus `figureShape()`,
  `elephant()`, `skirt()` (mouldings and frames of any size) and `scatter()`.
- The gopuram is made in code. The downloaded one had lost its colours and its figures were crude, so it isn't used.
- Photos: `CONTENT.photos.mandir`, 10 spots, one carved panel per bay (photo left, note right). Unused panels get a carved dancer.
- `CONTENT.mandir.wish` is the text above the prasad (it fades in from about 11 m away). Song: `CONTENT.music.mandir`.
- `material.userData.env` sets how much sky light a material gets (little under the roofs, very little in the shrine).
- Durga's gold (crown, jewellery, weapons, base) is worked out in her shader from colour and position.
- Pillars: 40k triangles near you, 13k beyond 8.5 m, with the original carving baked in `textures/pillar_normal.webp`. About 2.5M triangles on screen.
- The gold bell hangs left of the shrine (never in front of Durga Maa). Each click rings the next note of `TUNE` in `bellSound()`; it also rings softly as you arrive.

## The cinema (session 6)

- Suhani's brief: her photo of an old London cinema (cream and gold plaster, barrel vault, red velvet curtain with pink writing, armchairs, little lamps). "Everything should look very luxurious."
- `js/worlds/cinema.js` = the hall, the seat, the snacks. `cinema-parts.js` = light, gold carvings, armchairs, curtains, chandeliers. `cinema-show.js` = the film, the running order (`Show`), sounds.
- Running order: closed -> opening -> dimming (hall song fades out) -> film (film sound starts, 3.5 s per photo) -> thanks (5 s) -> closing -> clapping -> again (hall song fades in, "play it again" button).
  It starts 5 s after sitting down in the reserved seat; after that, only with the button. Standing up doesn't stop it, leaving the cinema does.
- Everything to edit is in `CONTENT.cinema` (film, seconds, curtain, reserved, thanks, thanksNote) and `CONTENT.photos.cinema` (any number). Hall song: `CONTENT.music.cinema`.
- Left click eats popcorn, right click sips cola (also Q and C). Both refill by themselves. They stay in the lower corners, below the screen.
- Lamps, wall lamps, ceiling glow and the light of the film are worked out in one shader (`hall()` in cinema-parts.js), not with real lights. Every material in the hall must go through `hall()`.
- The downloaded club chair was a photo scan with a black, torn back, so the armchairs are made in code in the same tufted shape. Used: lamp, popcorn, projector (`models/cinema.glb`), the weave of the fabric.
- Photos on the screen keep their true colours: `undo()` cancels the page's film look first.
- `ctx` gained `playMusic(url)`, `loadMusic(url)` and `canUse()`. About 2.6M triangles on screen.

## The club (session 7)

- Suhani's brief: her dark, blurry photo of a real night out. Ember orange, smoke, beams, a teal bar across the room, a SEA of people, eyes just above their heads.
- Story: she finds the drink "For Amrita" at the bar with the key beside it. When she drinks, the (detailed) bartender says the two lines in `CONTENT.club.bartender`,
  points at the photo booth, and the crowd opens a lane to it. She clicks print: countdown, 4 soft flashes, a strip comes out, and the scrollable strip opens. Stools can be sat on and turn with her.
- `js/worlds/club.js` = room, bar, DJ stage, booth, story, sounds. `club-light.js` = all light and smoke (`light.wrap(material)` for every material here). `club-people.js` = `Crowd` (GPU, moves in `MOVES`) and `Human` (bartender, DJ).
  `club-beat.js` = `analyse()` finds tempo and beats in the song, `Beat` follows it. Without a song: 122 bpm.
- Flashes are about one per second on purpose (photosensitivity). Keep any new flashing light under 3 per second.
- `world.smear` turns on the light trails (in main.js); `SETTINGS.turnBlur` and `SETTINGS.crowd` tune them.
- The strip is HTML (`showStrip` in main.js, `#strip` in index.html). `ctx.songTime()` = seconds since the song started.

## Suhani (session 8)
- `models/suhani.glb`: her Avaturn model (keep it exactly as it is, she loves it) with ten moves: idle, fall, getup, lying, bow, wave, dive, dance1 (twerking), dance2 (salsa), dance3 (dancing). Moves from Mixamo.
- `js/worlds/suhani.js`: loads her, blends moves (each move has its own spot on the floor, so she never slides), looks at you, blinks, smiles, reaches with her arms (`finger()`, `gesture()`), the slap gag, `glowText()` and the small made-up sounds.
- `js/worlds/hill-door.js`: main door scene. quiet, fall, thud, get up, wave + "hi", stand (can be slapped, waits 7.5 s or a second click on the door), slow bow, door opens, points the way. Plays once per visit to the site.
- `js/worlds/club-dance.js`: click anywhere on the dance floor. The crowd opens a circle (`crowd.gap`), she dives in, dances, dives out. Order in `DANCES`.

## The balcony (session 8)
- `balcony.js`: deck, flowers, table, scroll, and the whole ending in `tell()`. `balcony-sky.js`: Milky Way, stars, shooting stars, lanterns with reflections, the wish. `balcony-land.js`: valley, river, cliff, waterfall, woods, villages.
- Texts, finale song and fade timing: `balcony` block in `content.js`.
- Ending: letter button, song, scroll rolls up, lanterns + shooting stars, wish, her own lantern on the railing, Suhani beside her with the note, fade to black (waits until she has looked at Suhani, 45 s at most), last words. The screen stays black; refresh to start again.
- "Ammu" is used only in the note above Suhani's head.

## Speed and fixes (session 9)
- Black blot bug: some cards give "not a number" for pow() of a value just below zero (light shafts, film beam, waterfall); the glow pass smeared that pixel into a big black shape. `main.js` now gives every ShaderMaterial a safe pow() and cleans the picture before the glow.
- Models are meshopt-packed (`js/loader.js`), world code and models load only when needed, the next worlds' files are fetched quietly while she's on the hill, materials are prepared in one go (`ctx.warm`, `prepare`), worlds you leave free their graphics memory (`putAway`).
- Max 60 fps (`maxFps`), 24 behind a letter; sharpness adapts by itself (`LEVELS`), moving shadows every third frame.
- No pause screen. After Esc everything goes on; a click takes the mouse back. Controls and credits are on the start screen.
- Every hill material has its own shader key (`std({ key })`), or two different ones could share a shader by mistake.
- `notes.js`: cards that grow with the text. `NearNotes` (café) shows the note of the photo you look at; the wishing tree uses `noteCard` on both sides.
- Club: Q = dance (`onKey`), no crowd voices, `club-song.js` is a made-up house beat that plays only while `music.club` is empty. The photo booth can be entered (`inBooth`).
- Mandir: two bells at the top of the steps, music ducks for each ring (`ctx.duck(true, 0.35)`), no bell on arrival.
- Ending is timed with a real clock: fade starts `seconds` (45) after the button.

## Left to do
- Her photos, notes, letter and music; a check on her own laptop (speed, sound levels); GitHub Pages.
- Licence of the waterfall sound (Freesound 877724) still to be confirmed in CREDITS.txt.
