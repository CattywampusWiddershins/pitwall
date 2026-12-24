# Face mod trial (proof of concept)

Puts a head made from photos on one of F1 25's driver heads, as a SWOFTY addon. These are hand-run scripts, not part of
Pitwall. They become an Editor feature only if the result looks good enough in the game.

The game head keeps its own mesh: its vertices, texture layout and bones stay. That way its rig, expressions and
animations still work. Only its face moves onto the shape of the photo head, and the photo head's colours are baked into
the game head's texture.

## 1. Make a head from photos

Any head saved as an **OBJ with one PNG texture** will do. One way:

1. In Blender, use a photo-based head builder such as KeenTools FaceBuilder.
2. Take 3 to 10 photos of the face: from the front, from both three-quarter sides and from both sides. Use even light
   and a neutral face, with the eyes open and the mouth closed.
3. Line the head up with each photo, then let the tool make the texture from the photos (2048 or 4096 pixels).
4. Export the head with File > Export > Wavefront (.obj). Keep its texture coordinates (UVs) and choose any way up.
5. Save the texture as a PNG (8-bit RGB). If the OBJ has a material file naming the texture, give `-` in place of the
   PNG below.

A head from a photo scan works too. Crop it to the head first, and give it one texture.

## 2. Put it on a game head

```
node wrap.js <game head> head.obj head.png out --write
```

- `<game head>` is the face the career driver uses, e.g. `male_ls766`. The Editor's driver files show these names.
- F1_GAME is the game folder (default `E:/Xbox/F1 25`). The game is only read, never changed.
- `out/preview.png` shows the game head as it was, as it is now, and the photo head lined up. `out/Face trial.zip` is the
  addon. Install it in SWOFTY Launcher, turn it on and play: it shows in the podium and parc fermé scenes. Turn it off
  to get the original back.
- `node verify.js <game head> out/pack/files` reads the addon back as the game would and draws it next to the original.

What it does, in order:

1. Lines the head up (any size, any way up).
2. Moves the face onto its shape.
3. Lines up the eyes, brows, nose and lips by matching both textures and the surface shape.
4. Places the eyeballs behind the lids.
5. Bakes the colours. The rest of the head is brought to the new skin tone.

The hollows (the inside of the nostrils, the lids against the eyes, the inner lips) keep the game's own colours, shifted
to the new ones nearby.

`--debug` also writes the feature matches and the hollows as pictures. `--no-features` skips step 3.

`--even-light` is for photos lit more from one side. It evens out the broad brightness of the two sides of the face
and keeps the fine detail. It is off by default, because a face can have real differences between its sides.

Parts of the texture that are see-through (often what the photos did not show) are not used. The face gets the game's
colours there, brought to the new ones nearby.

## 3. Testing without photos

- `node mkstand2.js lewis_hamilton --other` makes a hard stand-in. It is a game head scanned again with a different
  mesh, texture layout and way up, made wider with a longer face.
- It also writes `stand2.truth.bin`. With `--truth stand2.truth.bin`, the fit is scored: how far each face point lands
  from the same place on the other face. In the last test this was about 2.5 mm (eyes 2.9, mouth 2.1, nose 1.6). 1.3 mm is
  as close as the stand-in allows.
- Stand-ins use game textures, so what they make is for your own game only.

## Not changed (yet)

- The normal map (fine skin detail), the expression shapes and the hair or beard of the game head.
- Only the textures of the face and its head are written.

## 4. Your face from a video (in the app)

The second way: a phone video of you turning round, fitted to a shape model of the game's heads, painted from the video and
drawn by Pitwall's own driver models. Your photos and video stay outside the repository.

1. Face points: the app's `src/face-worker.js` runs MediaPipe's face landmarker (Apache-2.0, `src/lib/mediapipe`, not in
   the installer yet) on frames of the video: 478 points each.
2. `node model.js model.bin` builds the shape model: every male game head put on male_ls766's mesh through the shared
   texture layout, and the main ways they differ.
3. `node points.js render <dir>` and `embed` find where each face point lies on a head, for each way the head is turned
   (the face's outline moves as it turns).
4. `node fit-me.js <points.json> model.bin embed.json fit.json 650 [--from s] [--to s] [--free-lens]` fits the shape and a
   camera for each frame, from the sharp frames between --from and --to seconds. Frames that fit badly are dropped. 650 is the
   lens (in pixels); --free-lens lets the fit find it. Judge the fit by its error against the face's width: about 1% facing the
   camera and 3% turned is as good as it gets. `fit-test.js` checks the fit on game heads left out of the model: about 1.7 to 2.3 mm.
5. `node bake.js fit.json <frames> <out> 2048 --points <points.json> --wb r,g,b --level 0.75 --flat 0.4 --despec 1
   --even 0.85 --sat 0.85 --tame 0.75 --hair-from <head>` paints the skin. It nudges each frame onto its face points,
   white-balances, leaves out shine, and takes out the room's light. That light comes out first by which way the skin faces,
   then the shiny spots are filled from the skin round them, and brightness over about 2 cm is evened out. The skin is
   brought to the game skin's brightness. The scalp is painted as the chosen hair's head does.
   A video in soft, even light (open shade, an overcast day) needs much less of this: white-balance on something grey or
   white in the room, and use `--level 0.15 --despec 1 --even 0.3 --sat 0.95 --tame 0.75` (no --flat), which keeps your own
   skin colour at the game's brightness. --level near 1 takes the game skin's colour, only for a video in coloured light.
   Where the video didn't see (under the middle of the chin, behind the ears, the lips) its own colours are carried on from round
   about, with the game skin's fine detail on top, so nothing shows a seam (`--game-fill`: the old way, the game's skin).
   The beard: `--beard 1.5` makes whatever is darker than the skin on the lower face darker in proportion (blending frames smears
   stubble into a haze); under the chin, where the video sees mostly shadow, the beard is made from how thick it is on the chin and
   jaw, thinning out down the throat to `--beard-line` (0.79 in the layout) over the neck's own skin. `--strands 1.5` draws it as short
   thin hairs over a thinned wash. `--neck 0.74` paints further down the neck for a video filmed from below (default 0.68); nothing bluer
   than skin is taken low on the neck (a collar, the wall). The app uses `--level 0.15 --despec 1 --even 0.3 --sat 0.95 --beard 1.5
   --strands 1.5 --tame 0.75 --neck 0.74 --no-scalp`. `--no-scalp` leaves the scalp to Pitwall: it paints the short hair the chosen
   hair's own head has painted on its scalp, in the hair's colour, when it draws the face (face.json `scalp: "hair"`), so any hair fits.
   The bake also writes `detail.png`: the game skin's pores, freckles and mottling (its colour over its own blur, `--detail-r` texels),
   not where the game face has its eyes, brows, lips or hair. Pitwall lays it over the colours as strongly as `skinDetail` says
   (face.json, 0 to 3, default 1; the model's `faceDetail` overrides it), and the skin's relief map with it.
6. The face goes in the data folder's `face/`: `face.json` { base, nV, hair, hairColour, skinDetail }, `face.bin` (the fitted
   shape), `head_d.png`, `detail.png`, and `eyeColour` (linear, the iris takes it). `driver-models.js` puts it on the base head when asked (`face: true`). Eyes, lashes, teeth and cap move
   with the skin. Another head's hair is matched through the texture layout, kept as far out from the skin as it was, and
   tinted (`hairColour`).
7. `preview.js` draws the painted head beside the video from the same cameras.

### In the app (Editor > Drivers > Face > You, dev mode for now)

`face-maker.js` runs steps 1 to 6 for the player: the window reads the video five frames a second (never copied: only the sharp
frames it uses go to the data folder's `face-making/` while it works), finds the points, the room's white balance (its pale, colourless
parts) and the hair's and eyes' colours (frames facing the camera). Once on each computer it makes the shape model from the player's own
game (`face-model/`, about a minute; `log.txt` there has what each step printed). Then `fit-me.js` (the lens found by the fit, every
sharp frame) and `bake.js`, each a process of its own. The face waits in `face-new/` until it's kept (the one before goes to
`face-before/`). The installer has the scripts it runs, by name
(package.json): a new one has to be added there. A face fitted by hand goes in the data folder's `face/`; with `pick` (a career's id) in
its `face.json`, that career's driver takes it on the next time Pitwall starts.
