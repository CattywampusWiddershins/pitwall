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
