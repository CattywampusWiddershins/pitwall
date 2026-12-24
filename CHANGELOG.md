# Changelog

What changed in each version of Pitwall, newest first. Each version is tagged in git (`v3.13.2`) and, from 3.13.2, published as a release on [GitHub](https://github.com/CattywampusWiddershins/pitwall/releases).

## 8.42.1

- Editor: a text sticker starts as "YOUR TEXT". Designs you've saved keep their own text.

## 8.42.0

- Your own face on your driver (dev mode): Editor → Drivers → Face → You makes a 3D face from a video of you turning round slowly.
  - Drop the video in and Pitwall finds your face in it, shapes a head from it and paints your skin, beard included. It takes about six minutes, and a minute more the first time, when it learns the heads in your F1 25. You can stop it at any time and use the rest of Pitwall meanwhile.
  - Then your video and your new face show side by side, turned the same way, to check it before you keep it.
  - Set your hair (any of the men's hairstyles in the game, shown on your face), hair colour, eye colour, how light your skin is and how much of its pores show.
  - It all happens on your computer: the video isn't copied and nothing is sent anywhere. It needs F1 25 on the same computer, and for now it only shapes men's heads.

## 8.41.0

- Race times for races logged with only the order: Settings → Data → Race times fills in the winner's time, the gaps, the laps down and every lap for them. Each driver's race is played out lap by lap from their qualifying pace that weekend, how they usually go in races against their qualifying, where they started (a car coming through from the back is slower in the pack and quicker in clean air), fuel, tyres, one or two stops and now and then a safety car. The times are fitted to the finishing order as you entered it (the order never changes) and to how long races at that track usually take. Fastest laps you already logged are kept. A backup is made first, the races are marked estimated, a race logged from F1 25 replaces one, and the same place in Settings takes them out again.
- The 3D replay of races recorded before 8.0, and of rebuilt races:
  - No car drives through a wall or off the road, also into the first corners.
  - Cars steer round each other instead of sliding sideways.
  - A car never goes through another to defend the inside: once a car is already on the inside, the one ahead keeps its line.
  - On the grid every car points straight down its grid box, not at the first corner.
- Broadcast mode:
  - The tyres shot uses Ferrari's wheels in every season, so the picture fits every wheel (the 2021 wheels showed part of the rim missing).
  - The openings made before the race are kept when you turn Broadcast off and on again, until you leave the replay, and a video of the same race uses them too (and the other way round), so they aren't made twice.

## 8.40.0

- Make videos from your phone or tablet: on a replay there, Extended highlights and Full race ask your computer to make the video. Pick its size (your phone's own screen held sideways, or 720p to 4K) and, in dev mode, whether it has commentary. The computer makes it (it says it's for your phone), then sends it over your Wi-Fi, and the Android app saves it to Movies/Pitwall. A note along the bottom of the phone shows how it's going, with a Stop button. The buttons are greyed out while the computer can't be reached, and nothing starts while you're in a session in F1 25. Keep Pitwall open on both until it's saved. The app updates itself from your computer first.
- The 3D replay of races recorded before 8.0, and of rebuilt races: the cars sit in the middle of their grid boxes, their noses just behind the line (they were a little to the right and too far back).

## 8.39.0

- The 3D replay of races recorded before 8.0, and of rebuilt races, races more like the real thing (the look only: who's ahead is still the race's own):
  - At the start the cars sit in their grid boxes, and they go down to the first corner in two columns, side by side into it. Each car falls into line as soon as no car is alongside it.
  - Racing into a corner, all race long: a car with another within half a second behind defends the inside most of the time, sometimes right over to the kerb. It picks its line before the braking zone and doesn't move under braking. The car behind picks its way in the braking zone: a dive up the inside into a gap big enough for it, now and then, otherwise round the outside. Both keep their sides through a chicane. Now and then the car on the inside runs deep and the one on the outside cuts back under it on the way out.
  - A car being lapped moves off the racing line on a straight for the car coming through.
  - Behind the safety car the cars weave to keep their tyres warm.
  - A car leaving the pits keeps to the pit side of the road until the white line ends.
  - Cars that had moved aside for another always go back onto the racing line.
- Broadcast mode: when the picture cuts to the champion's cool-down lap, the timing tower folds straight up to nothing.
- The title sequence: no car drives through the camera in the racing shots. Every season's opening is filmed again once, the next time it plays.
- Commentary (dev mode): choose for each video whether it has commentary. A tick box shows as the highlights, extended highlights or full race are made or saved, and a Commentary button shows on a story's highlights.

## 8.38.0

- Broadcast mode looks more like the real broadcast:
  - The driver's box along the bottom: the place (red for the leader, black for the rest), the first name and the surname in the team's colour, the team and its badge, and the car's number in the team's colour. It shows for the winner as they take the flag, and on long shots of one car when nothing else is along the bottom (about once a minute, the same driver at most every six minutes).
  - LAST 4 LAPS and LAST LAP: when a car is catching the one ahead quickly, their lap times side by side as they cross the line, with the time gained each lap (sector by sector on the last lap).
  - Team radio, as text in the race engineer's radio look (no sound). The team calls a driver in, or the driver asks to box, in the last third of the lap before the stop. A driver catching the car ahead asks whether they'll get there (or the one ahead asks whether they'll be caught), and the engineer answers with the lap it really happened, give or take one. At most three box calls and two other radios a lap, and you may hear a car that isn't on screen.
  - The timing tower starts the race shut to its top and opens with the red bars in the last third of the first lap. It always starts on Interval. A chequered flag shows beside each car as it crosses the line at the end. When the picture cuts to a cool-down lap, the tower folds away completely.
  - BATTLE IN n LAPS only shows for a car two seconds or more back that's taking 0.3 s a lap or more out of the one ahead, and the director cuts to such chases now and then. Once a car is picked it stays on screen 20 s at least; only a pass for the lead cuts in sooner.
  - The UNDERCUT graphic now shows, the onboard display shows on every onboard, and there are no name tags over the cars.
  - In a race that decides the title, the camera follows the new champion over the line and round the cool-down lap until the parc fermé (15 s of it at least; where the recording ends sooner it carries on), with a gold WORLD CHAMPION card. The highlights and extended highlights always include it.
  - All of this in the highlights, extended highlights and full race videos too.
- Grid rundown: wide team badges stay on screen, and long names stop short of the grid boxes.
- Older seasons (2014 to 2024) with the classic-season add-ons installed with the SWOFTY launcher, read from your own install: each driver's suit that season (in the driver pictures, the parc fermé and in the car), their helmet in the 3D replay, and the season's own team badges (Toro Rosso, Force India, Racing Point and so on) where you haven't uploaded one. Older drivers' faces from the add-ons are in the Editor's Drivers tab under "Older faces, from add-ons", wearing their team's cap.
- Commentary (dev mode): a Commentary button beside Broadcast mode in the 3D view. Both buttons fade out until the pointer comes near the top, as the timeline does near the bottom.
- Real lap data downloads give up after 30 s instead of waiting forever.

## 8.37.0

- Broadcast mode: the results at the end (race, drivers' and constructors' standings) play smoothly. Each page is put together once and then only moved, instead of being drawn from scratch every frame, and the 3D race under them is no longer drawn while they cover the screen. The highlights videos' results pages use the same pictures.
- Commentary (dev mode): commentators over Broadcast mode and the race videos, from the opening and the grid to the results. The lead calls what's on screen (passes, fights, pit stops, safety cars, the finish); up to two experts, one for each downloaded voice, look deeper. They only know what has happened so far, and talk about drivers' careers, streaks, rivalries and the record book. About 2,450 kinds of line, and the sentences you've heard are remembered so you don't hear them again: a full 23-race season test had no sentence repeated. Safety cars get steady talk (the field bunching up, who pitted, the restart), and "racing again" comes at the green flag. Turn it on in Settings → Commentary.

## 8.36.0

- Rain in the 3D replay, and in the videos and Broadcast mode made from it. When it rained in the race, the sky clouds over grey and the light goes flat, the track gets wet and shines with the cars mirrored in it, the cars throw up spray, rain falls past the camera, and drops sit on the lens in the onboard shots. The weather comes from what the game sent while the race was recorded. A race without it (an older recording, a reconstruction, a prediction) goes by the tyres: the rain starts 2 to 5 laps before most of the field is on intermediates or wets, and stops 2 to 5 laps before they go back to slicks. The track gets wet within a minute or so of heavy rain and takes several laps to dry.

## 8.35.0

- Parc fermé after the race, in Broadcast mode and in the highlights, extended highlights and full race videos. It's F1 25's own scene, at the place the game uses at each track: the top three's cars and drivers (in their own helmets, your editor helmet included), the 1-2-3 boards and the railings, the next four cars rolling in, the team staff in their team kit, the officials, the marshals and the photographers, all through the game's own cameras. The red bars wipe into it and out to the results. The timing tower, the driver names and the engine sound are off meanwhile. A track the game gives no parc fermé place (Jeddah) skips it.
- The race winner's card over the parc fermé, as the broadcast has it: small and upright in the bottom right corner, the driver dropping in over their own number, their name, then a RACE WINNER header with the picture closer.
- Broadcast mode pre-renders the parc fermé with the opening (about a minute the first time for each race; kept on this PC), so it plays without a hitch. Turned on mid-race, it puts the scene together live instead.
- Broadcast mode after the winner's flag: the camera shows only real fights (two cars within a second, anywhere on the lap). After the last of them it cuts to the winner's cool-down lap and stays there until every car is home, then the parc fermé.
- Replays: every car crosses the line. F1 25 stops recording just after the winner's flag, so the cars still on their last lap are brought home: those on the winner's lap on their gap in the result, lapped cars at their own pace. Cars already home slow down on their cool-down lap.
- Broadcast globe: the boards stay pinned to their races, even where they overlap. Each comes in the way the real broadcast's do (the line shoots out, the board grows from a sliver with the red bars, then the names slide in) and is gone for good once the globe has passed in front of it. How far the globe turns and how it tilts are worked out for each race so that every board passes behind it, and none is left at the end.
- Broadcast: the race-name card uses the branding's red bars (upright, their inner ends cut at 45 degrees) instead of the slanted stripe.
- Reconstructions of real races follow the real race lap by lap: the real lap times and places, pit stops, tyres and safety cars.
- Follow the Real Season rolls on into the next season, with Race Replay and Stories. A new career started after a finished real season gets that season as its real history instead of a simulated one.
- 3D replay: older seasons race their own cars, in their whole livery, from F1 25 add-ons installed with the SWOFTY launcher.
- 3D replay: the pit crews' skins hold together.
- Race Prediction: Jeddah gets its own safety car odds.

## 8.34.3

- Fixed: Broadcast mode on a title decider (such as Abu Dhabi) could stall Pitwall with a black window while it got the title showdown ready, and exporting a long race video could do the same. While it waited for each track to load (or for the video encoder), Pitwall checked whether it was ready flat out, without a pause. That left Chromium no quiet moment to clear away what reading a track leaves behind, so memory grew by gigabytes with every race until the app stalled or crashed. Now it waits for the track (or the encoder) itself, with a short rest in between. The title showdown for Abu Dhabi 2025 now gets ready with Pitwall at 1 to 3 GB, where before it passed 11 GB and crashed. The rests still run at full speed when Pitwall is minimised, so a render you leave running isn't slowed down.
- Leaving the race replay or the race simulation now frees its 3D track and cars, and the pre-rendered Broadcast pictures held in memory, a few seconds later instead of after a minute. Coming back reads them again (the pre-rendered pictures come from the copies kept on disk).

## 8.34.2

- Broadcast mode: the opening (title sequence, title showdown, race intro, grid) and the results pages are on the replay's timeline with the race. The slider, the clock and Play/Pause cover all of it, so you can pause, rewind and skip through the intro and the results like the race. Where the results run on past the end of the race's recording, the timeline runs on with them.
- Broadcast mode: once the opening is pre-rendered it waits, paused, on a Ready button instead of starting by itself. Press Play (or Ready) to start it.

## 8.34.1

- Title showdown: the gantry, the points board and the winner screens are whole again (they were cut into slices).
- Title showdown: every driver still in the fight with two races left is on the start gate from the start, such as all four in a 2025-style fight. A driver's line greys out from the race that puts them out, and on the closing gate their car drops back from the ones who can still win.
- Title showdown: no engine sound under its screens, and a race clip's engines stop when it ends (they carried on under what came next).
- Extended highlights and the full race MP4 of a title decider: the dive into the wheel nut shows the starting grid through the hole again.

## 8.34.0

- Title showdown music: the theme songs in Settings have a Title showdown section with its own song upload (without one, it takes its piece from the F1 theme). It plays after the title sequence, only before a race that decides the title. The social media showdown post uses the same piece.
- Title showdown before a deciding race: no permutations or hashtag. Every contender's win has its own race clip. It ends on the gantry: the lights go out, the light cars speed past, and everything but the F1 logo on the gantry fades away. That logo carries on into the race intro.
- Race intro: the logo glides to the top left corner and stays there through the intro (title card, globe, circuit, tyres, the Turn 1 fly-over) until the starting grid.
- Globe: turns at a steady speed and tilt, then tilts to the race. Black oceans, red land, its red glow centred on it. The race-name boards are pinned to their regions, wiped in by the red bars, kept on screen and apart, and hidden only when the globe is in front of them.
- Race intro transitions: the globe zooms and dissolves into the circuit, and the red bars close over the circuit and open on the tyres.
- Title sequence: the first driver's shot fades in inside the logo's gap as the camera dives in, and is already moving when it's seen.
- True Broadcast mode in a window shaped differently from the screen: the circuit map and the tyre labels now line up with the track and tyres (they were off, e.g. Brazil).
- Reconstructed races have extended highlights, the full race MP4 and highlights in Stories.
- A recording that stops before the flag (a retirement, leaving the session) plays to the end: the rest of the race is reconstructed from where every car was, finishing on the real result.

## 8.33.0

- Everything that was dev mode only is now on for everyone: True Broadcast mode and its opening (title sequence, race intro, starting grid), the theme songs and video size in Settings, highlights, extended highlights and the full race MP4, reconstructed races, Create Montage and the Season Montage, the title showdown post, and the Race highlights filter in Stories.
- Title showdown, remade after F1's 2021 title sequence: a start-light gantry with the showdown's words (its hashtag without the #, in capitals, such as FOR THE CROWN) and two rows of red lights, the contenders' cars lined up under it. Then each contender's wins on big screens along a wet night road (the winner, the race and that race's clip), a points graph of its own (lines with each race's points, a POINTS box at their ends, big race numbers on the floor) and plain gloss black cars, one for each contender (five at most), the leader a little ahead. Behind each car a tight stack of light trails in its team's colours runs back from the middle of its rear. It ends on the final graph with the names and an empty road. Broadcast mode's build-up to a decider, the extended highlights and the pre-race showdown post all use it.
- Season Montage, title section: the contenders' races in order, each one's finish with the Drivers' standings coming up over it. The standings start at the pre-race points and count up (fast, then slow), the rows swapping places as drivers pass each other. A driver who drops out of the fight is greyed out, then left out the next time. Races where none of them scored are skipped. No more graph in the montage.
- Season Montage music: each section (the opening, the season, the winners and podiums, the title fight, the champion) now gets its own piece of the song. Drag a piece's ends over the song as in Settings, pick how many times it plays (or Off), and choose how each section joins the next (a cut unless you pick a fade). The montage is as long as the pieces, and you can hear the whole of its music before making it. Pieces are remembered for each song.
- Montage cuts: the shots change on the song's hardest hits first, wherever they fall, so a run of big hits gets quick cuts. The 2.5 second minimum between cuts is gone (0.6 s now, so two cuts never land on the same hit); the beat slider sets how many cuts there are. The opening's circuits change on the beats and its words slam in on the two hardest hits near its end.
- Saved videos that follow Broadcast mode's camera (highlights, extended highlights, the full race) now show the minibox too: the other driver's onboard under their row in the tower, as Broadcast mode shows it live.
- Race intro: the dive into the wheel nut goes through the nut itself, and all three tyres have the hole from the start.
- True Broadcast mode: the results pages play the grid's music, as the real broadcast does.
- Stories: a Race highlights filter shows the Grand Prix and Sprint highlights videos.

## 8.32.0

- True Broadcast mode (dev mode): the full-screen button stays, and everything made beforehand is made at your screen's full size, so it's sharp in full screen. While it's being made the screen dims and says so.
- Race intro (dev mode): the tyres end with the camera diving into the middle tyre's wheel nut. Through its hole you see the next shot, which is now from Turn 1 looking back down the straight at the grid. Red bars close over that shot and open on the Starting Grid, and close again after the pole pair to open on the race. No names over the cars in that shot, and no drivers left floating where the cars were hidden for the tyres.
- Starting Grid card (dev mode): the diagonal line is gone; it has the grid's two red lines, clear of the words.
- Replays in True Broadcast mode (dev mode): never within 30 seconds of the moment. They're placed with hindsight in a quiet spell, and when they have to run over other action, it's action further down the order. The race goes on while a replay plays, as on television.
- The finish in True Broadcast mode (dev mode): the winner over the line, or in the minibox if someone else is passing right then, and the results after.
- Live championship graphic in True Broadcast mode (dev mode): it shows whoever it's about (the title rival who passed, or the leader in a decider), not the car on camera. A matching Constructors' Championship graphic comes up when a pass changes the top three teams.
- True Broadcast mode in a title decider (dev mode): the title showdown (the title fight's graph, the permutations, the hashtag) comes before the logo, as in the extended highlights. It's made once and kept on this PC.
- Highlights and extended highlights (dev mode) follow True Broadcast mode's camera; a moment it missed live is shown as a REPLAY.
- Full race (dev mode): a new button next to Extended highlights saves the whole race as True Broadcast mode shows it, with the opening and the results, as an MP4. It takes a while to make.
- Sprint highlights are a third as long as a race's, and extended highlights are in proportion to the race length too.
- Theme songs (dev mode): how the title sequence goes into the Sprint intro is now set on the race theme, under its title sequence.

## 8.31.0

- Theme songs (dev mode): every join now cuts straight to the next part by default, and each join has its own choice of Cut, Crossfade, Fade out then in, Fade out or Fade in: the song starting, start into normal, normal into end, each part into the next, and the end after the grid. Each part can also have a Start and an End piece (tick them on): the start plays first, then the normal piece, then the end. Together they can be at most half the part's length, and the normal piece gets what's left. Ticking one on takes its time from that end of the normal piece, so what plays stays the same until you move it.
- Title sequence racing shots (dev mode): the same eight shots in every race of a season, filmed once from the season's first recorded race and kept on this PC, so True Broadcast mode's opening and the extended highlights show exactly the same pictures. They're picked so the cars race close but never touch or jump. Every shot shows the red glow, the drivers' name tags are gone, one shot is a camera beside the track that the cars race past, and in 2026 seasons one shows the flaps opening on a straight. True Broadcast mode films them while the opening gets ready (once a season), and also prepares the intro's grey circuit beforehand so it plays without a hitch.
- Title sequence (dev mode): it opens on your logo in 3D. The logo is traced from your uploaded picture with smooth edges and made solid and glossy red, and the camera pushes in, turning as it goes, and dives into the logo's gap. Through the gap you already see the first driver, so the gap fills the screen with them and there's no cut. Tiny marks such as a ™ are left out. A logo without a gap grows, then fades to the first driver.
- Race intro globe (dev mode): a 3D Earth in the broadcast's colours, every race of the season a red dot. It turns west a region at a time, starting with this race's, and a board for each region names its races in calendar order with a line from each. This race is in red; on a Sprint weekend, races without a sprint are grey. Then it turns on to this race with its round, country and place.
- Race intro tyres (dev mode): filmed on the race's own main straight with the wheels its cars use. A soft rolls past close and low, then the three roll in and stop side by side, and the compound scale (softest to hardest, the weekend's three lit) and a box over each tyre come in. Each box shows the tyre's name, what it's for and its race pace against the soft from your practice running.
- The logo, the globe and the tyres are made beforehand, like the grey circuit, so they play without a hitch: True Broadcast mode makes them while the opening gets ready, and the extended highlights while they're being made. The logo is kept on this PC once made.
- Grey circuit (dev mode): grey ground all the way out, so tracks with little around them (Singapore) no longer show black gaps.
- Race intro numbers bar (dev mode): sized to the picture, so the laps, length, lap record and last winner always fit, on wide screens too. A long circuit name is shrunk to fit.
- Extended highlights (dev mode): the cars stay on the grid all through the fly-over before the grid. The lap and context box along the bottom is gone from highlights: the broadcast graphics already say it.
- Broadcast camera: the helicopter is used less, and only on laps 1–3, 11–13, 21–23 and so on (three laps on, seven off), and it doesn't have to be used then. With the scenery on, a camera with a building, a stand, trees or a bank in the way isn't picked, and one that loses sight of the car for half a second hands over to another.

## 8.30.0

- Theme songs (dev mode): a volume slider, and a stripe that shows where you are in the song. Each part has three play buttons before its lane: ▶ plays the whole part; ↻ plays its last 5 seconds, then loops from its start until stopped; ⇥ plays its last 5 seconds and carries on into the next part (title sequence into race intro, race intro into grid). Each part has a longest length (shown as "up to"); it can be shorter, and then it loops to fill the time.
- Extended and normal highlights (dev mode): shown with True Broadcast's graphics: its tower modes and penalty marks, and its battle, undercut and pit stop graphics along the bottom.
- Extended highlights title sequence (dev mode): between the drivers, short shots of the race's own racing in black, white and red (plain gloss black cars on glossy black asphalt, everything else gone) instead of still car pictures.
- Race intro (dev mode): always as long as the real broadcast's, whatever the song's length, with the song crossfaded to fit. The circuit is now the track's own 3D, untextured and grey, turning as it's shown and fading out past the circuit, with the lap, its three sectors and its corners drawn over it (each in 2 seconds). It ends high over the grid.
- Starting grid (dev mode): each driver's box appears as they're revealed. Between pairs, bars in the next drivers' team colours shoot out from the centre (the middle one first, then the next two, and so on), then fill back in to a dark dotted cover and draw back to the centre to reveal the next pair. The position suffix no longer runs into the centre strip, and first names have a shadow.
- True Broadcast mode (dev mode): turning it on at the start of a race plays the opening (title sequence, intro and grid, with the theme song); Skip intro starts the race. Turning it off brings back the replay's own controls and view.
- Reconstructed races (dev mode): they start cleanly on the grid on the real track length (no cars starting halfway round the lap or jumping), and lap times come from your own laps at that track in any season, or the lap record, so speeds are realistic.
- Season Montage (dev mode): any season can be picked. Races with no recording are reconstructed for it, and the note says how many.

## 8.29.0

- Race Replay: a season drop-down, so each year's races have their own list.
- Settings: an FIA logo upload. It's the round badge on Race Control messages and on the safety car, VSC and red flag banners in replays and live timing; without one, a plain badge.
- Replay tower: the "!" beside a driver is now only for penalties: yellow while under investigation, red from the decision until it's served (it used to show for contact too).
- Theme songs (dev mode): each part (title sequence, race intro, grid loop) has its own start and end, anywhere in the song, with ▶ for its start and ▶| for its last ten seconds.
- True Broadcast mode (dev mode): a button on a race's 3D replay. The camera and graphics are chosen for you: the leading pack on lap 1, then passes, battles and incidents, with REPLAYs of the big moments it missed. The tower cycles its own modes. Race Control at the top centre (DRS or overtake mode enabled; incidents noted, under investigation, then the decision, always before it's served), fastest laps and retirements; battle, undercut and pit stop graphics along the bottom; the championship when the title picture moves.
- Reconstructed races (dev mode): every race with a result but no recording, historic seasons too, is in the replay list, marked Reconstructed, and plays in 2D, 3D and True Broadcast.

## 8.28.0

- Music in montages and under the extended highlights is brought to a set, moderate loudness instead of playing at full strength.
- Driver banners (dev mode): the red stripes start after the surname, with a smaller gap between them. On short shots the banner comes in quicker, so its stats are fully shown, and it only appears on shots at least 3 seconds long.
- Reconstructed races (dev mode, behind the scenes): a race with no recording can be simulated so it ends on the real result: the real grid, finishing order and retirements, and the real gaps where known. No button uses it yet.

## 8.27.0

Season Montage (dev mode):
- The opening: the camera glides low over three of the season's circuits in the 3D view, with each city's name small in the corner. Then the picture darkens under drifting red and white bars and a fine dot grid. Two lines slam in, white then red, picked from the season (such as "22 DRIVERS. 1 TITLE." or "THE 2026 SEASON. EVERY LAP COUNTED."), and a white flash leads into the montage.
- Driver banners: on a shot of a race winner or podium finisher, a banner comes in at the top or bottom, from the left or right. It has the dotted team-colour band, red stripes, the handwritten first name over the bold surname, their race wins or podiums so far, and the flags of those races. It's gone before the shot ends.

## 8.26.0

Season Montage (dev mode):
- The way into the title fight: the montage's last shot plays on full screen, then shrinks back onto its race's screen at the back of the night scene. Red and white stripes sweep across with "THE FIGHT FOR THE TITLE" and the year, and then the cars set off from the first race. There's no cut from the montage into the graph.

## 8.25.0

Extended highlights (dev mode):
- The title sequence shows the drivers in reverse of last season's constructors' order (a new team first), and last season's World Champion always comes last.
- In a final race that decides the title, the contenders come last of all: the defending champion last among them, otherwise the championship leader. Then the title-fight graph plays, with how each contender can be champion and the hashtag, before the logo leads into the race intro. The title-sequence music carries on under it.
- The car close-ups in the title sequence are rendered sharp instead of blown up from a small picture.

## 8.24.0

Extended highlights (dev mode):
- A race or Sprint replay now has an "⤓ Extended highlights" button. It saves about 30 minutes of highlights as an MP4 and never posts it in Stories.
- The video opens on three new sections:
  - The title sequence: every driver in turn with a script first name and a bold surname, close-ups of the cars in between, ending on your logo.
  - The race intro: it starts on that same logo screen, then shows the Grand Prix title card, the globe turning from the last round to this one, and the circuit drawn in with its sectors, corners, laps, length, lap record and last winner. Then the tyres for the weekend.
  - The starting grid: a cover card, then the drivers two at a time from the back to pole, with the whole grid down the middle and a wipe in the outgoing team's colour.
- The race part has room for far more action:
  - Each moment gets a longer build-up and aftermath.
  - A fight between two drivers with passes within a minute of each other is shown whole.
  - If there isn't enough action, it adds the whole fastest lap and pit stops.
- It ends on the race result and championship pages.
- The theme song plays under the opening, and its grid part loops under the starting grid and again under the results pages. A Sprint uses the Sprint song for its intro and grid.

## 8.23.0

Theme songs and Sprint highlights (dev mode):
- Settings has a new Theme songs section where you can add the theme song and a Sprint version. Without a Sprint version, Sprints use the theme. The songs are kept on this PC only.
- Each song shows its waveform with markers for the title sequence, the race intro, and where the grid loop starts and ends. Pitwall guesses them from the song's loudness. You can drag a marker to fix it, and ▶ plays ten seconds from it.
- Create Montage uses the theme song by default, unless you pick another song.
- F1 now posts Sprint highlights in Stories, as it does for races. They end on the Sprint result.

## 8.22.0

Single Weekend:
- A Single Weekend now has the Stories page, covering the race and everything around it.
- There's no championship in a Single Weekend, so it has no standings posts, title stories, Title fight tab or championship trend in Stories.
- The highlights end pages show only the race result.
- The replay doesn't show the live championship graphic.

## 8.21.0

Season Montage title section (dev mode):
- The camera now zooms into each contender's win until that race fills the screen, plays a few of its moments, and zooms back out onto its screen.
- The race that decided the title gets the most time and ends on the champion crossing the line. The champion screen follows, and the video ends there. The final race is no longer shown twice.
- The title section takes about a minute of the montage, and the season's moments and winners come before it.
- Fixed: a screen in the title scene could show the winner's picture, stretched, instead of the race footage.
- The title scene's two lights now sit far behind the screens and move with the scene.
- Pass shots are now timed to the moment the cars actually swap places on track, so a short shot no longer ends before the pass.

## 8.20.1

- Title showdown (dev mode): a "Make again" button on F1's post, beside Save MP4, to make its video again (for example in the new one-camera style).

## 8.20.0

- The title fight (dev mode, in the Season Montage and F1's title showdown) is now one scene, filmed by one camera with no cuts. The points graph lies on a wet night floor; each contender's line is drawn by their own car from the replay viewer (the game's car for their team, your own livery on yours), a light trail behind it, moving steadily so nothing snaps. Every win by a contender has a screen at the back; the camera goes to the best win in each part of the season, where the race plays on the screen (or the winner's picture shows, without a recording), then back to the cars, and at the end rises over the whole season. Each race is marked by its flag with its number below; the names and the POINTS box stay on screen throughout.

## 8.19.0

- Title showdown (dev mode): the video is now made when you click Generate on F1's post, no longer by itself in the background. It's made like a montage, in the 3D view, so a recorded race shows its footage on the winner's screen; a race with no recording shows the winner's picture.

## 8.18.0

- Social (dev mode): when a title goes to the final race, F1 posts a TITLE SHOWDOWN video after the second-to-last race, in every season, old ones included. The post is there straight away, marked “Still generating…” while its video is made in the background (about a minute; the 3D view isn't used). The video: the title fight's points graph up to the second-to-last race, with the winners' pictures between its pieces; every contender's ways to the title on one screen, column by column; then a hashtag alone on grey, such as #HistoryAwaits.

## 8.17.0

- Season Montage (dev mode), once the title is won: it ends on the World Champion. A flash, the gold, the champion rising in and lifting the drivers' trophy over their head (drawn frame by frame from the game's own trophy animation, in that season's suit), then their name, WORLD CHAMPION and their wins, poles and points. The last six seconds; the rest of the montage makes room for it.

## 8.16.0

- Race highlights (dev mode): a lap card between two shots on different laps, as the broadcast's highlights have: panels sweep in, the lap number shows, and the next shot comes in under them. Shots on the same lap, lights out and the finish get none. In the app and in the saved video.

## 8.15.0

- Season Montage (dev mode): the title section is now the title fight, told in turns. A points graph, tilted back, grows a few races at a time, smoothly, with each race's points and a POINTS box; between its pieces, a big screen in a dark, wet night shows a race a contender won beside a WINNER panel with the winner's face. On the screen: the contenders fighting each other, else the winner passing someone, else the winner over the line; a race with no recording shows the winner's picture. Everyone still in the fight going into the second-to-last race is on the graph (before then, the leader and those in reach); a line goes grey after its driver drops out.

## 8.14.0

- Race highlights (dev mode) put every move for the lead in first, the eventual winner's before any other.
- Saved highlights draw the app's own timing tower, on Interval; while highlights play, the tower stays on Interval.
- The end pages show the teams' badges, your own logo at the top, first and last names on one line, and the leading team's badge behind its two drivers.
- Settings → Story graphics (dev mode): the size videos are saved at, from 720p to 4K; your screen's size by default.

## 8.13.0

- Race highlights (dev mode) end as the broadcast does: the race result with the winner, then the drivers' and the constructors' championships after it, ten rows a page, scrolling to the next ten. The champion's row turns gold once a title is decided. They're in the saved video too.

## 8.12.0

- Saved videos (stories, race highlights and montages) are now drawn a picture at a time, each exactly a 30th of a second on, so a slow moment no longer freezes or stutters the video; they're encoded at a much higher quality (about 20 Mbit/s full HD), with AAC sound, and usually take less time than the video lasts.
- Montages (dev mode) are planned first and drawn race by race, so each track is read only once: about half the time it took before.
- Race highlights (dev mode) have the cars' engine sound, as you hear it in the 3D view, in the saved video and when they play.
- Montages no longer show the halo's display onboard.

## 8.11.0

- **Race highlights (dev mode).** After every race that has a recording, the F1 account posts the race's highlights in Social. The video runs eight minutes for a full-distance race, and proportionally less for a shorter one. It starts with lights out, picks the race's best moments in race order and ends with the winner crossing the line. Title rivals come first, then passes (higher places count more), battles, contact, undercuts and restarts. An undercut shows the first driver stopping, then the second, then follows the second out of the pit lane to see where they rejoin. It uses the broadcast cameras, with the tower in full screen. Each moment is a chapter mark under the video, and **Save MP4** saves the video with the tower in it.
- **Create Montage (dev mode).** A new button at the top of Social. Add a song from your PC, pick the season, races, drivers and type: title fight, overtakes, battles, contact and drama, race wins, or one driver's season. The shots change on the song's beats, and a slider sets how strong a beat needs to be. Nothing is drawn over the picture. The montage is made once, kept on this PC and posted, and it can be saved as an MP4 or deleted.
- **Season Montage (dev mode).** A preset in Create Montage covering every driver and every race so far. About half is moments from the season, then each race winner and podium finisher once (their best finish, the latest time), then the title fight, ending on the champion. F1 posts it as "The Season So Far" until the last race.

## 8.10.0

- **Save a story's video as an MP4.** Contact and battle videos in Stories have a **Save MP4** button in their controls. The video is played through in full HD with the caption along the bottom, then saved wherever you choose. It takes about as long as the video itself.
- **No more playing on the wrong car.** A story's video, Race Replay and Race Prediction now wait until the track and every car, number, helmet and driver have been read from F1 25, then start. Until then the view says what it's reading.
- **The tunnel at Monaco is open.** With Scenery on, a wall stood across the road at the tunnel entrance. It was a stand-in the game only uses for reflections, and it's gone. Two similar stand-ins in Baku are gone too.
- **Passes show up in Race Prediction.** A car that had passed someone in the race could stay drawn behind them for half a minute or more, especially on narrow tracks. Now the car that was passed makes room, and the 3D view matches the order within about a second.
- **No pit lane at lights out.** In Race Prediction every car counted as in the pits at the start, and at Monaco they cut the first corner along the pit lane. Fixed.
- **Dragging a stop moves it lap by lap.** In the strategy editor, dragging a stop used to send it straight to the last lap.

## 8.9.0

- **A smoother 3D replay.** Each car is now drawn in far fewer pieces once it's more than a few metres away, and casts its shadow from one simple shape. In a busy view, such as the middle of the grid at the start, a picture takes about half as long to draw.
- **Garages with their insides.** With Scenery on, every team's garage is furnished as in the game: the team's colours and logos on the walls, benches, monitors, tyre racks and lights. Each team also has its stand on the pit wall and its markings in the pit box.
- **No more snapping in Race Prediction.** Cars used to jump sideways or jerk backwards to get out of each other's way. Now they look a few seconds ahead at where the others and the edges of the track will be, and move across in good time. Where there's no room to go beside, a car eases off and tucks in behind. This also applies to recordings from before 8.0.
- **A new strategy editor.** Change strategy now uses the strategy bar. Right-click a tyre to pick its compound, drag a stop along the bar to choose its lap, and use Add stint or Remove stint. The laps always add up to the race distance, and stops already made stay where they are. It opens right in the right-click menu.
- **The right-click menu works in full screen.** Right-clicking a car in a full-screen Race Prediction replay now opens the menu.

## 8.8.0

- **Drivers in the cars.** Every car in the 3D replay has its driver in the team's suit and gloves. Their hands stay on the wheel and steer with it, using each team's own moves from the game. Now and then they press a button on the wheel, put the pit limiter on at the pit entry, shake a fist after contact that did damage, and wave after the finish.
- **Steering wheels drawn properly.** Every team's wheel, 2025 and 2026, is drawn piece by piece: its own buttons and labels, a carbon face, the screen and the rev lights. Ferrari's speckled wheel and the sponsor logos on Alpine's are gone.
- **A working wheel screen.** On the car you're following, the screen on the wheel shows speed, gear, rev lights, place, lap and battery. What an older recording doesn't have shows a dash.
- **Scenery and engine sound for everyone.** The 3D replay's Scenery and Sound buttons are now in every copy of Pitwall, not only in dev mode. Both are still off until you switch them on.
- **Race Prediction is switched on.** Once a practice session is logged, the Race Prediction tab simulates the coming race lap by lap and plays it in the 3D replay.

## 8.7.0

- **Driver pictures look like studio photos.** The main light is a soft box, so shadows fall off gently; creases, the collar and the space between the arms and the body are shaded; hair casts the shadow of its strands; eyes have a catchlight; edges are smooth. Every driver's picture is made again in the new look, a fraction of a second each. The Editor's live view looks as it did.
- **Pit crews move as the game has them.** No more floating, sinking or twisted crew members (the front jackman, the feet). Boots and gloves are in the team's colours, and the patch on the back of one suit is there.
- **Garages on the left.** Where the garages are on the car's left, the whole stop plays the other way round: the gantries' pillars stand on the garage side, and the crew come from it and go back to it. Writing on suits, kit and tyres still reads the right way.
- **Team gantries and kit.** The gantries holding the wheel guns' hoses are in the team's colours, with the game's wheel guns, wing guns, jacks and wing remover.
- **Nose changes.** The car's own nose and front wing come off, and the new one in the team's livery goes on.
- **The crew walk out and back.** They come out of the garage before the car arrives and walk back with the old tyres and nose. The car goes up and down on the jacks as it does in the game.
- **Driver poses in the Editor** are read the same way as the crews', so some shift slightly, and the right knee in "Hands crossed" is fixed.
- **Checking for updates** works when GitHub is busy: Pitwall reads the latest version from the release page instead of saying "GitHub said 403".
- Race Prediction is still being tested. It isn't switched on yet.

## 8.6.2

- **Wings move again in the 3D replay.** In 8.6.1 they stayed still.
- **Jacks at pit stops.** The front and rear jacks are there, lifting the car as the crew work. The crew wear their boots and gloves, and the tyres they carry are the car's own.
- **Cars turn into their pit box.** A car turns into its box and out of it, instead of sliding sideways.
- **Cars keep apart.** In races recorded before 8.0, cars close together move aside without going into each other or off the road, and wait behind where there's no room beside.
- **Onboard Back sits to the left**, as you look back.
- Race Prediction is still being tested. It isn't switched on yet.

## 8.6.1

- **Pit crews change the wheels.** The crew now takes each wheel off the car and puts the new one on, and the old tyres only appear once they've come off. The car stands still in its box for the whole stop.
- **Onboard Back sits to the left,** like Onboard Front.
- Race Prediction is still being tested. It isn't switched on yet.

## 8.6.0

- **The safety car uses the pit lane.** In the 3D replay the safety car now waits at the end of the pit lane, pulls out just ahead of the leader, and goes back down the pit lane at the end of its last lap.
- **Pit stops take their real time.** The crew now works at a normal pace, and the car stays in its box for as long as it really did. A stop where the car shuffled in its box no longer shows as two stops. Races recorded from now on keep the game's own time for each stop.
- **Tyres are changed at the stop.** The car leaves on its new tyres, and the tyres the crew carries have their compound's colour.
- **Tracks added by SWOFTY add-ons in 3D.** Tracks that aren't in F1 25 but come with a SWOFTY add-on, such as Kyalami, now show in the 3D replay.
- Race Prediction is still being tested. It isn't switched on yet.

## 8.5.0

- **The safety car in the 3D replay.** When the safety car is out, the game's own safety car now drives ahead of the leader, with its lamps flashing. It comes out ahead of the field, the cars close up behind it, and it pulls away on its last lap.
- Race Prediction is being tested. It isn't switched on yet.

## 8.4.0

- **Pit crews in the 3D replay.** Every stop in a race now has the team's own pit crew, in their kit, changing the tyres with the game's own moves. A slow stop has a tyre that won't come off, a stop after damaging contact can be a new front wing, and a time penalty served at the stop has the crew waiting first. The crew works to the length of each stop, so the car leaves when it really did. In races recorded before 8.0, the car now turns into its pit box.
- **Cars start in their grid boxes.** In races recorded before 8.0, the cars now line up in their own staggered grid boxes instead of in a line.
- No wings open on the run from the grid to the first corner when the start is on a straight mode straight.
- The 3D replay now plays at 1x to start with.
- Races recorded from now on keep each car's front wing damage, so wing changes are shown as they happened.

## 8.3.2

- **Set UDP Format to 2026 for active aero.** With the 2026 Season Pack, F1 25 only sends active aero and Overtake when UDP Format is set to 2026 in its Telemetry Settings. Pitwall’s own instructions said 2025, which was wrong. They’re corrected, and Pitwall now tells you when the game is on the old setting.
- **Wings move in every 3D replay.** Where active aero or DRS wasn’t recorded, Pitwall now works it out from the track’s own zones, the throttle and, for DRS, the gap to the car ahead. It can be slightly off.
- **The active aero display moves.** Its two lines are slanted in corner mode and turn flat in straight mode, along with the wings.
- **Look behind in the 3D replay.** Onboard is now Onboard Front, and the new Onboard Back looks back over the rear wing.
- **Broadcast stays with your driver.** When the driver you’re watching is about to be passed, it now cuts to their rear camera instead of to the other car.
- **Fastest laps show everything.** Gear, revs, battery and active aero are shown in the 3D fastest laps too. Laps you already have get their gear, revs and battery from the race’s recording, if there is one. Qualifying laps set before this version don’t have them.
- The timeline in the 3D replay is hidden until you move the mouse to the bottom of the picture.

## 8.3.1

- **Race Replay in a single weekend.** The menu of a single weekend now has Race Replay, so you can watch its race back, in 3D too.
- Parts of the track in the 3D replay, like the road in Austin and the edges of the grass in Miami and at Silverstone, no longer have the wrong picture on them from a distance.
- Scenery around the track and engine sound for the 3D replay are being tested. They aren't switched on yet.

## 8.3.0

- **Watch your races back in 3D.** Race Replay now has a 3D view: press 3D at the top of a race, or of the fastest laps, and it plays on the real track with the real cars. The tracks and cars are read from your own copy of F1 25, so the game has to be installed on the same PC. Races recorded from now on show every car exactly where it was. In the ones you already have, the cars follow the racing line.
  - Follow a car, sit onboard, look from above or see the whole track, with any driver in view.
  - **Broadcast cameras.** The Broadcast view is cut like a TV race: cameras beside the track that turn to follow the car, a helicopter, and now and then an overtake from onboard.
  - The timing tower, the standings, the speeds and the driver's dashboard can be switched on and off, and resized with Scale graphics.
  - The fastest laps can be compared side by side, with the gap and the sector times.
- **Videos of the moment in Stories.** Stories about contact show it from onboard, and stories about a battle or a new rivalry show every pass as it would look on TV. This needs a recording of the race and F1 25 on the same PC.
- **Comments in Stories fit the post.** Fans now reply to what the post is about and to the drivers in it.
- **Champions celebrate.** A new champion posts about the title, and so does the team. For the constructors' title, the team and its drivers do.
- **Teams post about both of their drivers** after every race: wins, podiums, points, or the lap a car retired on.
- **Retirements are posted as they happen,** by F1 and by the team. Retirements after contact with another car already have their own story.
- **You can see who fans are talking about.** Their posts now carry the drivers' names as hashtags, instead of the lap number.

## 8.2.4

- More work on the 3D race replay, which is still being tested and isn't switched on yet. Nothing else changes.

## 8.2.3

- More work on the 3D race replay, which is still being tested and isn't switched on yet. Nothing else changes.

## 8.2.2

- More work on the 3D race replay, which is still being tested and isn't switched on yet. Nothing else changes.

## 8.2.1

- **Pauses are left out of race replays.** If you paused the game during a race, the replay used to stand still for as long as the pause lasted. Now it carries straight on, in the races you already recorded too.
- More work on the 3D race replay, which is still being tested and isn't switched on yet.

## 8.2.0

- **Titles that end level on points.** If two drivers or teams finish the last race on the same points, Live race now gives the title to the one with more wins. Before, it said the fight went on to the next round.
- More work on the 3D race replay, which is still being tested and isn't switched on yet.

## 8.1.0

- **More variety in the drivers' pictures.** In the Drivers tab's Poses, you can now tick several poses for Full body and for Profile. Each driver gets one of them at random and keeps it, and "Make the whole grid" deals them out again.
- **The celebrating poses are gone.** Standing and trophy poses stay. If one of the celebrating poses was ticked, the usual ones are used instead.
- **Social posts are in the right order on race day.** Posts about contact or a battle during the race only react to what's happening at that moment. The drivers' interviews and how it all ended come after the flag.
- More work on the 3D race replay, which is still being tested and isn't switched on yet.

## 8.0.0

- Groundwork for a 3D race replay, which is still being tested and isn't switched on yet. Nothing changes for now.

## 7.10.0

- **Trophies.** In the poses from the podium ceremony, the driver now has the trophy in their hands, read from your own copy of F1 25 like the drivers themselves.
  - **The right one for the race.** A win graphic or video shows that Grand Prix's trophy, with its country's ribbon. Las Vegas and Madrid have none of their own in the game, so they get their country's. Circuits without one at all get the game's Grand Prix cup.
  - **Championships** have the drivers' trophy.
  - **New poses:** smiling down at the trophy, cradling it, and a thumbs up with it. They're ticked for Win and Champion to begin with, and the rest of the trophy poses have clearer names and a list of their own.
- **A new championship graphic.** The champion stands in front with the drivers' trophy. Behind them are up to four of the races they won that season, each with that race's trophy and the suit they wore.
- **Win and title videos** keep raised arms and the trophy below the headline.
- **Team caps** fit the made-up faces: their hair no longer comes through the top.
- The drivers' pictures are made again the first time each is needed, so pages may take a moment to fill in.

## 7.9.0

- **The drivers, from the game.** Pitwall can now make every driver's picture from F1 25 itself: their own face and hair, in their team's race suit. It's the new Drivers tab in the Editor. Tick "Show these in Pitwall" and they show on every page, card, graphic and video.
  - **The suit follows your career.** Each driver wears the suit of the team they drove for that season. When a driver signs for a new team, the announcement shows them in the new team's suit, and they keep their own until they've actually moved. Teams the game has no suit for get a plain one in their colours.
  - **Faces:** every driver in the game has their own. Yours is picked from the game's made-up faces, and you can give any driver another one. A driver without a face wears a black helmet.
  - **Team cap:** tick "Wears the team cap" for any driver. Some of the older drivers wear one by default, because the game has no proper hair for them.
  - **Turn and light them:** drag a driver to turn them, and every driver's picture uses that angle. The full body and the profile have an angle each. Brightness, contrast, colour, warmth and the side the light comes from are there too, also shared by all drivers.
- **Poses.** The Poses button lists 30 of them, standing and celebrating, and shows each on the driver. Tick where each one is used: full body, profile, win, champion or pole.
  - Win and pole graphics pick one of theirs at random, so they're not all the same.
  - With two or more ticked for Champion, the championship graphic is a collage of them.
- **A car for every team.** Teams without a car picture, like Racing Point, now get F1 25's car in their own colour, with their logo on it. APXGP and Konnersport have their real cars from the game.
- **Kimi Antonelli** is now just that in the graphics, videos and posts.
- The drivers and the cars need the desktop app, with F1 25 installed on the same computer. The phone and tablet app shows the pictures your computer has made.

## 7.8.1

- **Team pages on ultrawide screens:** the car no longer gets cut off and covered by the stripes at the top of a team's page, and the team's name shows again.

## 7.8.0

- **Every team's real car, from the game.** Pitwall can now make the teams' car pictures from F1 25 itself: each team's own car, with its own livery and sponsors. All the cars are seen from the same side, at the same size, just like My Team's. Use "Cars from F1 25" on the Teams page for all the teams at once, or "Car from F1 25" on a team's page for one.
  - **Pick the year:** Pitwall asks whether you want the 2025 or the 2026 cars.
  - The new pictures show everywhere the cars do, in all your careers. "Default car picture" on a team's page brings the old one back.
  - This needs the desktop app, with F1 25 installed on the same computer.
- **My Team's car has its whole floor.** The sides of the floor were missing in the Editor's 3D view and in the car picture. To update your car's picture, use "Use a livery design" on your team's page again.

## 7.7.3

- **Comments that fit.** Comments under an interview now react to what you were asked and what you answered. Talk about winning your home race and the comments are about the home win; say sorry for contact and people notice. The same goes for the other drivers' interviews. A comment only names a driver who is part of the story, so nobody praises someone else for your interview any more.
- **Kinder fans.** Most comments are now friendly. The sharp ones are kept for contact and rivalries, and your own fans defend you there. Contact where nobody was at fault is mostly called a racing incident.
- **Graphs draw line by line.** In the videos of the title fight, the decider, the title lap by lap and the season review, each line now draws itself race by race, and the names fade in one after the other at the end. The top name no longer shows early.
- **The title race video is wide.** It now has the same shape as the other graphs, with bigger names, and the points count up with the lines.
- **The video you click is the one that plays**, also when the same video is in the feed more than once.
- **Phone and tablet app:** your team's car numbers now show there too, and the app keeps them for when the computer is off. To get this, update the app on your device.
- **Tablets held upright:** with the sidebar unpinned, the page no longer ends up squeezed into the corner.

## 7.7.2

- **Your posts go where they belong.** A post about one of your moments (a pole, a win, a podium, Driver of the Day, a record) now sits right after that moment in the feed, not at the top. You can post about an old race, and posts you've already made move to their moment too. A post about a rivalry, or about nothing in particular, stays where it was when you posted it.

## 7.7.1

- **The title race graph shows the right drivers.** The race that decides the title shows everyone who could still win it going into that race, so a three-way final shows all three. In the races after the title is settled, the graph shows the top three.
- **The social platform uses the whole window.** The feed now fills the width. On a wide screen it runs in two columns of cards (three on very wide screens), and the side column is wider, with the standings added.

## 7.7.0

- **Stories is now a social platform.** Your career's news plays out as a feed on a social network of your own, called boxbox to start with. In Settings → Social platform you can give it a different name, upload a logo, and pick its colour and font. The old Stories page is still there as Classic view.
  - **Who posts:** F1's account posts results, records, previews, the Friday analysis, Driver of the Day, Fan Voice and the standings. The outlets post your interviews, contact, rivalries and rumours. The full article is still there under each post, with its graphics.
  - **Drivers and teams:** drivers post their poles and wins (grand slams and hat-tricks get said), and their team posts too, both with the winner video. Drivers reply under qualifying and race results and congratulate each other. They don't post about rumours or rivalries; the outlets cover those.
  - **The race as it happens:** between lights out and the result, contact and late passes for the lead are posted at the lap they happened. Fans react to everything, and F1 and the outlets post the big moments: a penalty, title contenders, or rivals. Fans' own posts can be switched off.
  - **Fans:** fans reply to everything and post their own takes, each with their own name, handle and way of writing, and no line repeats under one post.
  - **Followers:** every driver and team has followers. A following grows with points, wins, podiums, poles, places gained and Driver of the Day, and shrinks with retirements and contact. Hit a popular driver and their fans come for you in the replies and unfollow you. Trending topics and the most-followed drivers sit beside the feed.
  - **You:** post, reply, like, and edit your bio and handle. A post can be about one of your moments: a pole, a win, a podium, Driver of the Day or a record, and its graphics and video come with it. It can also be about a rivalry, including a new one you start from the post box, and your rival's fans answer back.
  - **Videos:** videos are made from your results, played in the post and saved as an MP4. There is one for the starting grid after qualifying, the Driver of the Day vote, the race winner, the world champion (in gold), the constructors' champions, and the title showdowns going into the last race. The title race is an animated graph showing only the drivers still in it, and every other graph (the decider, the title lap by lap, rivalries, the season review) is animated too. First names use your first-name font.
- **Dashboard:** recent results run oldest to newest, with the latest on the right.

## 7.6.1

- **The dashboard's header, tidied.** The car stays above the change in shade at any window width, and your portrait ends where the shade changes. Your name sits on the white stripes in the darker band, with your first name centred above your surname, and the chips for your place, points, lead and predicted finish sit above the stripes, so nothing overlaps.
- **First names in the team's colour.** On the dashboard and the driver pages, your first name is in your team's colour with a dark shadow, overlapping the top of the surname a little.
- **Bigger first names in your own font.** A script like Northwell has small letters for its size, so a first-name font from Settings → Fonts is now drawn about one and a half times larger, on the dashboard, driver pages and driver cards. Without one, first names look as before.

## 7.6.0

- **A new dashboard.** It now looks like the driver and team pages.
  - **The header:** your team's colours with your car, your number as the game draws it, and your portrait at the far right. Your name runs across white stripes, with chips for your championship place, points, lead and predicted finish.
  - **The race weekend, joined to it:** the next round with its track outline lit in your team's colour, the weekend's sessions (ticked as you log them) and Log weekend. Beside the track is your record there, from your career: your best and your last qualifying and race, and who won last time. When the season is over, it offers the season review and the next season.
  - **Below:** the season as one row of big figures, both standings, and your recent results as cards (click one to open that round).
  - **Teammate battle:** drawn like the Head to Head graphic, with both of you in your team's colours. It's part of the page, not a graphic to save.
  - **Goals:** drawn the same way, with big blocky bars. Wins, podiums and poles get a block each, with a line at your target; any past the target are in gold. Points goals are one bar with the same line, and a championship-place goal is a row of places with yours lit up. Goals against a teammate or another team show you side by side, and goals not yet met show where you're on pace to finish.
  - Rivalries and the latest graphics are no longer on the dashboard. They're still on their own pages.

## 7.5.0

- **Drivers and Teams in F1's look.** The Drivers page is now a grid of cards, four across, each in the team's colours with a dot texture. Each card has the first name over the surname, the team, the car number, a round flag and the driver's portrait. Top right is this season's place and points, or the figure you've sorted by. The Teams page is two across, with both drivers and their small portraits, the logo in a circle and the car side-on.
- **A driver's page.** It opens with their first name over a big surname, "country | team | number", and their portrait in front of their number. Below, Statistics: the season (position, points, Grand Prix and sprint points, wins, podiums, poles, top 10s, fastest laps, DNFs) and a Career stats card, with "highest race finish ×n". The green "added" figures sit next to the career numbers. The tables below are as before.
- **A team's page.** The car big at the top, the team's name across white stripes, its drivers and logo, then two driver cards. Statistics shows the season and a Team summary (entries, points, highest finish and grid position ×n, podiums, poles, titles).
- **Each team's own car numbers.** F1 25 draws every number from 1 to 99 in each team's style, for the 2025 and the 2026 cars. Pitwall reads them from the game on your PC, cuts the number out once and keeps it in its folder (nothing from the game comes with Pitwall). They're on the driver pages and on the dashboard. Your own teams, My Team and a phone or tablet show the number in the display font.
- **A font for first names.** Settings → Fonts has a First names slot. F1 has used a script for first names since 2025 (Northwell, by Set Sail Studios, sold separately). It's used on the driver pages and in the Driver of the Day and pole graphics. Without one, first names look as they did.
- **Standings: the whole driver in the top three.** The podium cards showed only the top of a driver's head, like Verstappen's cap. They now show head to waist at any window size.
- **The taskbar shows your logo.** In 7.4.4 the taskbar button could still show Electron's icon. It now shows your logo too.

## 7.4.4

- **Race strategy: the plan that finishes highest, not the one quickest on paper.** Where passing is hard, an extra stop that's quicker on paper drops you behind cars you can't get past, so it plays out slower. Your plans are now ranked by where they're likely to finish. Each one is raced 300 times with the same overtaking model as Live Race, from the qualifying grid (before qualifying, a grid in order of everyone's quickest practice lap), with the other cars on the grid's quickest plan. At Monaco a one-stop now comes first, with where it's likely to finish and how much slower it is on paper. The plan you pick, Live Session's list and the engineer's race plan follow the same order. Where passing is easy, the quickest plan on paper usually still comes first.
- **Your logo as Pitwall's icon.** The logo at the top left (the F1 logo, or one you uploaded in Settings) is now Pitwall's icon, on a dark rounded square: on the taskbar while it runs, and on the Pitwall shortcuts on the desktop, in the Start menu and pinned to the taskbar. Change the logo and the icon follows. Windows can take a moment to show it.

## 7.4.3

- **Editor: the car's cockpit, properly tidy.** Odd flat panels and floating pieces were still showing in the cockpit of both cars. F1 25's car model has a second copy of every part that isn't placed on the car, and Pitwall was drawing it, so the sidepods, the cockpit tub, the mirrors, the wheels and the steering wheel were piled up in the middle of the car. That copy is left out now. The curved panel behind the cockpit opening is also back where it belongs.
- **Editor: stickers only where you put them.** 7.4.2 said the game uses some areas of the car's texture twice, like the inside of the cockpit and the sidepods. That was wrong: it was the stray copy of the sidepods. A sticker on a sidepod now only shows on the sidepod, in the editor as in the game.

## 7.4.2

- **Editor: your design on the 2014 Lewis Hamilton helmet.** On this helmet the colour changed in the game but the original artwork stayed on top of it. Part of its artwork sits in the helmet's shine, not its colours, so it showed through any design. The export now gives the helmet, and its fin, the plain shine of the blank helmet, so only your design shows.
- **Editor: the helmet's fin in the game.** 7.4.1 painted the fin, but the game couldn't read what it wrote, so the fin showed blank. It now gets your design. Export the helmet again to update it.
- **Editor: car stickers mirror properly.** Stickers placed on Flat with Mirror on, including through a group's Mirror, never appeared on the other side of the car. They now do, turned and flipped as that side needs, with text still reading the right way. Flat stickers on the car have their own "Mirror on the other side of the car" tickbox.
- **Editor: a tidy cockpit.** The steering wheel, paddles and dials were floating in the middle of the cockpit, because in the game they're held by the driver. They're left out now.
- **Editor: stickers on shared areas.** The game uses a few patches of the car's texture twice: the inside walls of the cockpit share the sidepods', and on the 2025 car a piece of the floor does too. A sticker there shows in both places, as it will in the game. The selection box and the mirror now go on the one you can see.

## 7.4.1

- **Editor: the helmet's fin.** The small fin on the back of the helmet is now in the editor and gets your design. Before, it was missing from the editor and kept the original helmet's colours in the game. It's painted with the same layers as the rest of the helmet, so a stripe over the top carries on across it, and the export includes it. The editor reads the helmet from F1 25 again once to pick the fin up.

## 7.4.0

- **New in the Editor: My Team car liveries (BETA).** A Car livery tab, next to Helmet and Sticker maker, for designing your My Team car, on the 2025 or the 2026 car. Put it in the game with SWOFTY Launcher.
  - **On the car in 3D:** the whole car, with every part and the tyres, as F1 25 has it. Put stickers straight onto the car from any angle, and they cover every part under them as one piece: a stripe runs over the nose and the chassis without a break. Drag them to move them; the box's corners size them and its top handle turns them. Only the surfaces facing the sticker are painted, so it doesn't come through on the underside of a wing.
  - **Views and parts:** Front, Left, Right, Back and Top buttons, and a part picker (front wing, nose, body, sidepods, engine cover, halo, mirrors, rear wing, diffuser) that shows one part alone, zoomed in.
  - **Flat:** the livery laid out as the game has it, with the original faintly over it as a guide.
  - **Everything from the helmet editor works here too:** shapes, text, your images, colours and gradients, effects, blend modes, auto-mask, mirroring across the car, groups, lining up and the keyboard.
  - **In the game:** "Export SWOFTY addon" makes a zip that puts your livery on the Lewis Hamilton livery of the My Team car. Install it in SWOFTY Launcher, then pick that livery for your team in the game. Turn the addon off to get the original back.
- **Your livery as your team's car.** On the Team page of a My Team career, "Use a livery design" lets you pick one of your liveries. Pitwall puts it on the car and takes its picture from the side, like the other teams' cars, and that picture appears wherever your car does: the team pages, the banners, Live and the race graphics.
- **Editor: a more lifelike 3D car.** The tyres are on the car, and the parts the livery doesn't cover show as they do in the game: dark carbon, metal rims and brake discs, glass.

## 7.3.1

- **Race engineer: the right lap time in practice and qualifying.** He sometimes read out the lap before the one you'd just finished, because F1 25 starts the new lap before it records the old one. He now waits for the lap you actually did.
- **Race engineer: only a purple lap is "fastest of anyone".** He used to say it whenever you were P1 on the timesheet, even after a lap that wasn't the fastest of the session. A lap that's your best but not the session's is a personal best, with how far off the top you are.
- **Race engineer: hearing you better (BETA).** Fixed from a whole race's radio:
  - "What's the gap to…" misheard as "hit us up to…" or "hit us the captain…" is now taken as the gap question. It used to be answered about contact.
  - A name half heard, like "Oris" for Norris or "land" for Lando, now counts.
  - "Stop updating me on Norris" stops following him, and "stop updating" stops following everyone. They used to be answered with the strategy.
  - "Fewer updates" means less radio. It used to turn the radio up.
  - "I had a moment" is no longer taken as Isack Hadjar (his three-letter code is HAD). The same goes for other everyday words that happen to be driver codes.
  - "My rears are overheating", even heard as "rays" or "ears", gets advice on what to do about it, with the laps left in the set. The fronts and cold tyres work too.
  - "Are we pulling away from…?" and "…are catching us" get the gap and whether it's closing.
  - Telling him it's raining gets the weather and the forecast.
  - "Thanks mate" is answered as thanks, not as a hello.
  - A noise or a stray word ("pfff") gets no answer at all, instead of "Copy".

## 7.3.0

- **Editor: sharper helmets in the game.** The texture sent to the game is encoded more carefully, so gradients and glows come out smoother and closer to what you made. Exporting takes a few seconds longer.
- **Editor: smaller exports.** The helmet's texture files inside the zip are compressed now. SWOFTY has less to copy and the game less to read.
- **Editor: share and back up designs.** In My designs, the ⇩ button next to a design saves it as a `.pitwall-design` file with its images inside. "Open a design file…" at the bottom of the list reads one back in as a new design.
- **Editor: lighter design files.** Imported images and auto-masks are stored once and shared between designs, so designs with photos save faster and take up less room. Older designs switch over the next time they're saved.
- **Editor: keyboard.** The arrow keys nudge the selected sticker (2 mm on the helmet, staying on the shell; 1 pixel on the Sticker maker canvas). Hold Shift to move ten times as far. Ctrl+D duplicates and Ctrl+G groups the selected stickers.
- **Editor: eyedropper.** Next to every colour there's an eyedropper that picks a colour from anywhere on screen: the helmet, an image you're copying, or another app.
- **Editor: lining things up.**
  - Dragging a sticker on the helmet snaps to the middle line. Hold Alt to place it freely.
  - With several stickers selected (Ctrl+click), you can line up their left edges, middles, right edges, tops or bottoms, or spread three or more evenly across or down. On the helmet this follows its curve.
- **Editor: blend modes.** Each layer has a Blend choice under its opacity:
  - Multiply darkens: good for shading, tints and dirt.
  - Screen lightens: good for highlights.
  - Add adds light: good for glows.
- **Editor: a nicer 3D view.** The helmet reflects a soft studio surround. You can choose the paint's Finish (Gloss, Satin, Matte) and the Lighting (Studio, Day, Night, Garage) to see how a design looks in different light. This is only how the editor shows it: the game lights helmets its own way.

## 7.2.0

- **Editor: stickers that follow the helmet wrap round its curve (BETA).** A sticker set to Follow surface is now measured along the helmet from its middle, like vinyl smoothed on by hand.
  - It isn't cut off where the shell curves away towards the front or back: a long stripe or arrow along the side carries on round the back.
  - It no longer jumps when you drag it across a curve.
  - It can be bigger than before (up to 60 cm across).
  - Stickers in your existing designs look as they did. Click Follow surface on one to switch it to the new wrap.

## 7.1.2

- Behind the scenes: groundwork for a part of the Editor that's still being tested. Nothing changes for you yet.

## 7.1.1

- **The folded sidebar's logo is back to its full size.** In 7.1.0 it shrank to a sliver while the sidebar was folded. The icons still stay where they are when it opens.

## 7.1.0

- **Editor: 65 more shapes (BETA).**
  - Lines: a thin line, double and tapered stripes, a wave, an arc, dashes, hazard stripes, fading bars, a corner swoop and a double slash.
  - Basics: half and quarter circles, an oval, hexagon, pentagon, octagon, plus, cross, crescent, parallelogram, trapezoid, six-point star, starburst, drop and shield, plus square, triangle and hexagon outlines.
  - Racing: a roundel, a tyre, chevrons, shark teeth, a shooting star, a crown, a laurel, a blade, a crosshair and a chequer strip.
  - A new Patterns group: dots, carbon weave, honeycomb, diagonal stripes, camouflage and triangles.
  - 21 more flags: Belgium, Austria, Hungary, Finland, Denmark, Sweden, Switzerland, Canada, Mexico, China, Thailand, Argentina, Poland, Ireland, Portugal, the United Arab Emirates, Qatar, Bahrain, Azerbaijan, Singapore and New Zealand.
- **Editor: the Stamp buttons work.** Clicking Stamp next to 3D/Flat, or a sticker's Projection buttons (Follow surface, Stamp from view, Wrap round), did nothing in 7.0.0.
- **The folded sidebar keeps its icons in place.** When it opened as you pointed at it, the driver card appeared and pushed every icon down, so you could miss the one you were going for. The icons now stay exactly where they are, and only the labels and the driver card appear.

## 7.0.0

- **New: the Editor (BETA).** A new tab where you design your own F1 25 helmet on a 3D model and put it in the game with SWOFTY Launcher.
  - **Stickers:** shapes (stripes, flags, racing graphics), text in any of your fonts, and your own images, each on its own layer. Layers can be resized as a whole or by width and length, turned, flipped, mirrored to the other side, renamed, hidden, locked and grouped. Groups move, mirror and duplicate together.
  - **How a sticker goes on:** *Follow* bends it with the helmet's curve. *Stamp* puts it on straight from the angle you're looking from, so it keeps its exact shape there and straight lines stay straight. *Wrap round* runs it front to back, for stripes. A 3D/Flat switch shows the whole texture laid out.
  - **Looks:** a base colour, or two fading into each other. Each layer can keep its own colours or take a solid colour or a gradient (images too), with hex codes on every colour. A layer can also get an inside or outside stroke, a glow and a shadow.
  - **Auto-mask:** a layer can hide the parts the layers above cover. The mask stays as it was made until you update or remove it.
  - **Background remover:** click the parts of an imported image to clear them.
  - **Sticker maker:** a second tab with a flat see-through canvas and the same tools. Stickers saved there are in Add → Custom in every editor.
  - **In the game:** "Export SWOFTY addon" makes a zip named after your helmet. It puts your design on Lewis Hamilton's 2008 (or 2014) replica helmet, so in the game you pick that helmet for your driver. Turn the addon off to get the original back. The texture goes to the game at 4K (twice the size of the game's own helmets) or at the game's own 2K. The underside and the strap are left as the game has them. Export PNG saves the flat texture, and Load texture… takes one made in Blender or Photoshop.
  - The editor needs F1 25 installed: it reads the helmet from the game's files the first time.
- **The interface keeps its size in bigger windows.** It used to grow as the window got wider. Settings → Look now has an **Interface size** choice instead.
- **The sidebar can fold away to icons.** It opens when you point at it, and a click pins it open.

## 6.4.0

- **Race engineer: he talks on his own now (BETA).** Since 3.30.0 the desktop app took itself for a phone following the computer's race, so the engineer never said anything unprompted: no drop zone, no clock, no fastest lap, no updates on the cars you follow. Now he does, in every session. The same mistake also stopped the setup notes closing when you made the change, Pitwall learning each track's pit-lane time loss, and the passing stats being kept. All of those work again.
- **Race engineer: weather calls.**
  - In the race, on slicks: rain expected in about 15 minutes and 10 minutes, each with the lap it should arrive, then about 5 minutes with how many laps that is.
  - If the plan's next stop for dries comes before the rain and your tyres can last until it arrives, that stop is dropped: "We're predicting rain around lap 32, so try to extend the stint. Better to box once for inters than twice." Live no longer calls that stop either.
  - In qualifying: when rain is coming, whether there's time for one clean dry lap from where you are (garage, out lap or flying lap), and a "last chance for a dry lap, go now" as the window closes. If there isn't time, he says so.
  - In practice: a heads-up about 10 minutes before the rain.
- **Race engineer: tidier radio.** No gap is read out as "0.0" just after a stop, a car you follow isn't given twice in one breath, trends under a tenth a lap are left out, the call for inters is said properly ("Box for inters, box box. Slicks are 9.6% off dry…"), and a safety car that flickers off for a moment doesn't get a "green flag" call.
- **Tyre sets keep their laps all weekend.** F1 25's tyre age starts again in every session, so a set you ran in FP1 showed as 1 lap old in FP2. Pitwall now puts each lap you finish down to the set on the car and adds them up across the weekend. Ask the race engineer about your tyres and he gives the real age ("Mediums, 9 laps old, 6 of them from earlier sessions"), and Live shows it too. In the race, a scrubbed set from practice or qualifying shows the laps it already has. This needs Pitwall running during the earlier sessions. A lap driven again after a flashback isn't counted twice, and a set the game shows as unworn (a restarted session) starts from zero.
- **Race engineer: hearing you in practice and qualifying (BETA).** The example sentences the speech recognition is given now match the session. Practice uses car-feel words (understeer, the rears overheating, stiff over the kerbs, bottoming out), qualifying uses the cut-off, traffic and push laps, and the race keeps gaps and stops. Before, every session used race talk, so practice words were misheard ("the car is very stiff on the curves"). "My radio's overheating" and "my radius is overheating" are now read as the rears.

## 6.3.0

- **Media: answer out loud (BETA).** In an interview in progress, "Answer out loud" has each reporter read their question in a voice of their own, and you answer into your microphone. What you say is written into the answer box, where you can still edit it before publishing. When an answer dodges the question, is very short or opens something worth pressing, the reporter may ask a follow-up, with two at most in an interview. With an AI key, the follow-ups react to what you actually said. Listening stops when you've finished talking, or press "Done talking", or the push-to-talk button. You can skip a question or stop at any time, and typing your answers works as before. This uses the race engineer's downloads: a voice and the speech recognition from Settings → Race engineer. The more voices you download, the more the reporters sound different.
- **Contact that the stewards let go is no longer forgotten.**
  - Race reports now mention a second contact when it damaged a car, put a car out or involved you, not only the most serious one. Contact that damaged both cars says so, along with the fact that the stewards took no action.
  - The race engineer remembers your contact for 3 minutes, or 5 when you name the driver, so "he drove into me" a lap later still counts. He says when it damaged your car, theirs or both, and his damage call names who it came from ("Contact with Verstappen. Front wing…").
- **Contact after a spin.** When a car had already spun or lost it and the car behind ran into it, the race report, the contact story, the drivers' quotes and the interview questions now say so ("lost the car on lap 12 and Piastri, right behind, had nowhere to go"), instead of "went for a gap that wasn't there". When the stewards blamed the car that spun anyway, that's said too. In a live race, Pitwall spots spins from F1 25's motion data, and a car crawling far below its usual speed at that spot. Races logged before this are checked once against their recording, if they have one. The race engineer knows the difference too: "You'd lost it, he had nowhere to go."
- **Media opens at the interview that's due:** post-race after a race, then the next round's pre-weekend, post-qualifying after qualifying, and so on. If you've started it, it opens. If not, a "Next up" card starts it in one click. Unfinished interviews from earlier are listed separately, to open or discard, instead of the oldest one always opening. "New media session" starts on the same interview.
- **Race reports:** a driver whose winning run ends isn't also mentioned again as last time's winner ("three straight wins ends with a retirement" then "Bahrain winner did not finish this time"). Driver of the Day is given with the share of the fans' vote, not a rating out of 10.
- **Radio overlay:** the last slanted letter at the edge of a line is no longer cut off.

## 6.2.0

- **Race engineer: hearing you (BETA).**
  - **The best option, on an NVIDIA graphics card.** In Settings → Race engineer → Hearing you, "Best (NVIDIA)" uses a much stronger speech model that runs on your graphics card. It's a one-time 1.2 GB download. Each sentence takes about a tenth to a quarter of a second. It holds about 1 GB of the card's memory and only works for that moment after you speak, so the game keeps its frame rate. The memory is freed after 30 minutes unused. The choice only shows on PCs with an NVIDIA card.
  - **Nothing you say is lost.** The microphone now stays open while you use the radio, so recording starts the moment you press, with the third of a second before it. It also keeps a quarter of a second after you let go, so the last word isn't cut off. It closes after 5 minutes without a word, or when the engineer is turned off. A quiet microphone is brought up to a good level.
  - **More words put right:** "Matt" for Max, "lap, bye-bye" for lap by lap, and misheard words in a question about "him" or "her".
  - **Your last 20 clips are kept** on your PC (in the engineer's folder, never sent anywhere), so a misheard one can be looked into.
- **Race engineer: damage.** He now reads your car's damage from F1 25, part by part: front wings, rear wing, floor, diffuser and sidepods, plus DRS and ERS faults and gearbox and engine damage. Ask about it, and he tells you which parts are hit and how badly. He suggests a new front wing at the stop when it's worth it, and reminds you the floor, diffuser and sidepods can't be fixed at a stop. In the race, he also tells you unprompted when a part takes a hit.
- **Race engineer: understanding you.**
  - "What position is Verstappen?" now gives Verstappen's position, not yours.
  - "Him", "he" and "they" mean the driver you asked about last: "What's the gap to Norris?", then "Can we undercut him?"
  - "Give me the gaps to Norris lap by lap" follows Norris.
  - "He drove into me" and other ways of saying it count as contact.
  - A long comment about other drivers gets a reply, not a gap.
  - The undercut answer was the wrong way round: it said you'd come out ahead after a stop. It now says how far behind you'd come out, and how much you'd need to find on fresher tyres.

## 6.1.1

- **Setup notes under parc fermé.** You can now tell the engineer how the car feels in qualifying and the race too. He suggests only what you can still change: the front wing in the garage (in qualifying, and before the race starts), and the brake bias and on-throttle differential on the wheel. If none of those would fix it, he tells you so.
- **Setup notes, in steps the game uses.** A suggested change starts from the nearest step the setting can take, so the differential moves in 5% steps even when it isn’t set to a multiple of 5.

## 6.1.0

- **Race engineer (BETA).** A race engineer who talks to you on the team radio, and listens when you talk back. It's off until you turn it on in Settings → Race engineer, and it's still being tested: it can mishear you or get things wrong.
  - **Voices.** Nine voices to choose from, each with a preview. They're made on your PC, and nothing is sent anywhere. Each voice is a one-time download, and there's a team radio sound to go with it. With the engineer off, Live Session plays your uploaded pit-call sounds as before.
  - **Unprompted calls** in the race: the start, pit calls with the tyre, safety cars, tyre life in laps, penalties as they're given, and the flag. In practice and qualifying he calls each lap's time and place, the cut-off, traffic, and the clock. How much he talks is up to you: just the calls, normal, or chatty.
  - **Talking back.** Push to talk on a wheel or controller button (give it "UDP Action" in F1 25's controls, so it works on PC or console), or a keyboard key. Pick your microphone, and try it with the live test in Settings. Speech recognition is a one-time download, and also runs on your PC. There's a faster option and a more accurate one.
  - **Ask in your own words.** He listens for keywords, so there are no set sentences: gaps, who's around you, lap times (anyone's), tyres, the next stop, where you'd rejoin, the undercut, fuel, battery, weather, the championship, and more. A **Help** tab lists what you can ask, with examples.
  - **Practice and qualifying too.** Ask "Where am I losing to Verstappen?" for a corner-by-corner answer, ask whether you're safe in qualifying, or ask for your sectors.
  - **Follow a driver.** "Keep me updated on Piastri" gets you their gap, their stops, and who's around them. In practice and qualifying you hear about each of their laps.
  - **Before the race.** Once qualifying is logged, "What's our plan for the race?" gets the strategy, what the cars around you should do, who you'll be fighting, and where you should finish.
  - **Chatter.** He answers what drivers really say on the radio: appeals after contact (he knows who hit whom and what the stewards decided), penalties and track limits, blue flags, crashes, frustration, and celebrating.
  - **Hearing you right.** Misheard names are put right ("Lecler" becomes Leclerc), and so are misheard phrases in a question about a driver ("Captain Verstappen" becomes "Gap to Verstappen"). What you said shows corrected.
  - **The radio graphic**, TV-style: your name and number in the team colour, moving bars, your words, then the engineer's. It shows in Live Session and in Race Replay (at 2x or slower).
  - **Over the game.** The radio graphic can also show on screen over F1 25, in borderless or windowed mode, with clicks going straight through to the game. You can move it and resize it, set the background and text opacity, and pick the longest message before it scrolls.
- **Setup notes (BETA).** In practice, tell the engineer how the car feels ("loose rear at turn 10"). He suggests a setup change for that corner's speed, and the note stays on the practice dashboard and the post-session screens until you change that setting.

## 6.0.9

- Work on features still being tested, switched off in this release.

## 6.0.8

- Work on features still being tested, switched off in this release.

## 6.0.7

- Work on features still being tested, switched off in this release.

## 6.0.6

- Work on features still being tested, switched off in this release.

## 6.0.5

- Work on features still being tested, switched off in this release.

## 6.0.4

- A race from a single weekend no longer shows up in your career as a race that was never logged, after the single weekend is deleted or while you switch between saves. A recording that still shows up in the wrong save has a **Not this career’s** button to put it aside.

## 6.0.3

- Work on features still being tested, switched off in this release.

## 6.0.2

- Work on features still being tested, switched off in this release.

## 6.0.1

- Work on features still being tested, switched off in this release.

## 6.0.0

- **Live Session.** Live Race is now Live Session, and follows practice and qualifying as well as the race. Practice and qualifying get their own timing dashboard:
  - your place on the timing sheet, with the gap to P1 and to the car ahead
  - the lap you're on, sector by sector: purple for the quickest of anyone, green for your best
  - in qualifying, the cut-off, and how far you are either side of it
  - the cars nearest you on track, and what they're doing (flying lap, out lap, in lap)
  - your tyre, fuel and battery, and your recent laps
  - the whole field's timing tower
  - the clock: the session in bold (FP1, Q2, SQ1...), then the time left
- **A debrief after every session, not just the race.** Between sessions, Live Session shows the debrief of the one just finished, until the next one starts:
  - **After practice:** your place and best lap, each run you did (short or long, its pace and how much it fell off a lap), and the timing sheet.
  - **After qualifying:** your grid place, the result, and for the race the strategies your practice suggests and the fuel to carry.
- **No strategy to pick before the race.** Live Session builds the race strategy from the tyre you start on, and keeps it up to date as your tyres go, as it already did when nothing was picked.
- Work on features still being tested, switched off in this release.

## 5.8.1

- Work on features still being tested, switched off in this release.

## 5.8.0

- **The championship moves in Race Replay.** Played at 2x or slower, the live standings in a replay slide into their new places as positions change, as they do in Live Race. Faster than that they're redrawn each second, so nothing blurs.
- Groundwork for features still being tested, switched off in this release.

## 5.7.2

- **A calendar announcement shows the calendar as it was announced.** Once the season it announced had started, its graphic was drawn from that season's calendar as it is now, so the 2027 calendar announced during 2026 showed Kyalami, brought in mid-2027, instead of Miami. It now shows the rounds that were announced, dated as the season runs them.

## 5.7.1

- **The expected strategies after Friday.** The post-Friday story now gives the quickest plan from Friday's long runs, with its tyres and the laps to stop on (and the window around each stop), then the next two plans and how much slower they are: "The quickest way through the 50 laps looks like a two-stop: Medium, Medium, then Hard, stopping on laps 18 (13 to 23) and 36 (31 to 40). A one-stop on Medium to Hard is 0.3s slower..."
- **A strategy graphic** goes with it, next to Expected pace and Long runs: the three plans as bars across the race's laps, a block per stint in its tyre's colour, each stop marked with its pit window, the time against the fastest, and the tyres on Friday along the bottom (pace against the medium, loss a lap, laps they last) with the cost of a pit stop.

## 5.7.0

Teams, Drivers and Records in the newer style, and a story after Friday practice.

- **Teams as livery cards.** Each team in its colours with its car and logo, this season's place and points (with a bar against the leader), its drivers and its all-time numbers (career gains in green, as before).
- **Drivers as portrait cards.** Each driver standing in their team's colours in front of their number, this season's place and points, the name stacked F1-style and the career numbers along the bottom. You're outlined and tagged.
- **Team and driver pages** open with a hero in the team's colours: the car and logo (or the driver and their number), the season, the facts, then the numbers as tiles and the points season by season as a chart, your career's seasons lit up. Picture buttons sit under the hero.
- **Records as cards**, a tab for each kind (career totals, streaks, in a season, age, constructors): the holder in their colours, the figure large, and who on today's grid is closest, with a bar towards it. The records you hold are outlined, and the ones set in your career are tagged. Records set in your career are a timeline at the side, and Held by you names the record you're nearest.
- **After Friday.** A story once Friday's practice is in (Practice 1 and 2, or Practice 1 on a sprint weekend): the fastest team over a lap, on the long runs and overall (qualifying and race pace counted equally), a team quick on one and not the other, the least consistent of the front-runners, the best of the rest and who has most to find. Two graphics go with it: each team's expected pace (qualifying and race, bars) and its long runs (box and whiskers of every long-run lap, fuel and tyres evened out). It's worked out from Friday alone, so it doesn't change once Saturday's sessions come in.

## 5.6.1

- **Track and team news graphics open again.** A track's breaking news (a new venue, a deal, a replacement like Kyalami's) and a team joining the grid couldn't be enlarged or saved, from the story or from Recent graphics on the dashboard.
- **Other drivers' words before the weekend.** The race preview now has quotes from the driver on a winning run, the championship leader, the last winner, the nearest chaser, a driver at their home race and others near the top, each in their own words for where they stand, with a quote graphic. Yours is written for you until you do the pre-weekend interview, then it's your own words.
- **Grands Prix by their proper names everywhere:** results, practice, standings, preview and title graphics, race reports, qualifying and sprint stories, the weekend pages, records and the AI's notes. The South African, Saudi Arabian, British and Mexico City Grands Prix (and the South African sprint), not "South Africa GP". Interviews you've already done are shown with the right name too.

## 5.6.0

- **A calendar changed mid-season makes the news.** Once a session of the season has been logged, a track brought in or taken off in Settings is kept track of, and the press tells it after the last race run by then: a replacement (with the breaking track graphic), a track added with nothing replaced, or a race cancelled.
- **Its contract comes with it.** A track brought in that already has a deal for the seasons after is announced on that deal, with this season added on: "BREAKING: South African Grand Prix replaces Miami Grand Prix on 11-year deal" (2028 to 2037, plus 2027). If the deal had already been announced, the story says it has been moved up. Either way, the track is no longer new on next year's calendar.
- **The season preview keeps the calendar the season started with,** not the one it was changed to.
- **A season already under way** whose calendar no longer has the tracks it was announced with has the change told once, from now (before the next weekend).
- **Grands Prix by their proper names** on track graphics and in the new stories: the South African, British, Spanish and Mexico City Grands Prix, not "South Africa Grand Prix".
- **Pre-weekend interviews come after the race preview,** before practice.

## 5.5.1

- **Today's race distance for a track from the World Map.** A track added from the World Map now gets the laps a Grand Prix there would run today (the fewest that pass 305 km: Kyalami's 4.529 km makes 68), not the laps of the last race held there (72 in 1993). Tracks already added are corrected once, where the laps were still the World Map's; ones you changed are left alone. A new track with no laps entered gets the same.
- **A track F1 raced at long ago isn't new.** Stories and interviews knew a circuit's past only from 2016 on, so Kyalami's return was "a brand-new venue for Formula 1". They now know every Grand Prix since 1950 from the World Map: "the first race there since 1993", "Formula 1 is back here for the first time since 1993". And a round only on the calendar, not yet raced, no longer counts as the last time F1 was there.

## 5.5.0

My Team's Car development, Finances and Sponsors, rebuilt around how F1 25's My Team works.

- **Car development.** The four areas as the game rates them, each with its change since the season began; update them whenever you like and every update is kept, so the season becomes a line (with the parts fitted marked on it). Parts go through research (research points, the round it's due before, delayed or not), then are built for both cars or one driver's (the cost goes into Finances by itself, a rating gain onto the area) and fitted. The three facilities: level, staff and Engineering's research points a week. And **power unit and gearbox wear, read from the game** during sessions for both your cars: engine, turbo, MGU-H, MGU-K, energy store, control electronics and gearbox, in percent worn. Upgrades logged before show among the fitted parts.
- **Finances.** Your balance, the cost cap used (with where you'll end up at this rate), income a week, the season's income and spending and the engine. The balance through the season with each round's income and spending, and where the money comes from and goes. Most entries go in by themselves: each active sponsor's weekly income every race week, signing bonuses when a sponsor signs, part builds, and the engine contract each season (set its cost, and the cost cap, at the top of Add an entry).
- **Sponsors.** Each with its signing bonus, weekly income, contract, core value, seasonal goal and loyalty (five steps, set with a tap). A goal Pitwall can measure (constructors' points, podiums, wins, position, finishing ahead of a team) is tracked from your results; any other you count up yourself. The title sponsor gets its own card. Fan rating and sentiment, from the Corporate screen. And offers to compare, with what each is worth over its contract, signed with one tap.

## 5.4.1

- **A career starting in 2026 starts on the 2026 grid.** Since 5.3.0, a career that began in 2026 or later started on the real 2025 grid (kept as history) instead: no Audi, no Cadillac, and for My Team no team of your own, so they were missing from the standings and everything built on them, and driver goals had no drivers to pick. Saves caught by it are put right the first time they're opened, as long as nothing has been logged in that season yet.
- **My Team from 2026 is the 12th team**, alongside Cadillac, and the setup says so.
- **Any teammate for an owner-driver.** Your teammate in a My Team career can be anyone in the driver pool (the grid, F2, F3), a legend or a driver you create, as a team principal's drivers already could.
- **The My Team dashboard looks like the Driver Career one**: both championships as bars side by side, goals and the title fights, the latest from the paddock and the latest graphics.
- **Your team is breaking news.** A My Team career opens with the story of your team joining the grid, with its graphic: your colours, your logo, your base.
- **Choose your first season's calendar.** A new career shows that year's real calendar, to cut, reorder, add rounds to and set sprints on, for any first season (it already could past the real data).
- **Remove a round in Settings.** A round with nothing logged can be taken off the season's calendar outright (✕), besides being left out with Included.
- A driver goal with no driver picked says "Pick a driver" instead of looking set.

## 5.4.0

- **Pre-weekend press conferences.** A new kind of interview, before anything has run at a round. Its questions come from everything Pitwall knows going in: your last visit to this track in the career (and how many times you've won there), a brand-new venue or one back on the calendar, the track's new deal, how hard it is to overtake there, your home race, the last race (the result, contact you had, your teammate beating you), the title as it stands (a lead to manage, a gap to close, a title you can win this weekend, your first race as champion, a title already won or out of reach), streaks going in, milestones this weekend could bring (a 50th or 100th start, a 10th win), rumours about you, the teammate battle, rivals, the archrival, feuds, form and goals.
- **Session interviews keep to the session.** After qualifying, the sprint or the race, the questions are about what happened in it and what it changed (the championship, a title won, a decider to come); the last race, past visits, form and the season move to the pre-weekend press conference.
- **More to ask about after a session.** The race: places gained or lost on the opening lap, laps led (and a win led from lights to flag), the fastest lap, overtakes made, a stop under the safety car or how the safety car changed things, and a wet race. Qualifying: the gap to pole when it was close, a first pole, a front-row lockout, beating your archrival. The sprint: contact and battles in it. And many more general questions for every kind of interview, so the same ones come round less.
- **Many more things for drivers to say.** Every situation drivers are quoted on now has up to 12 lines (8 for each level of the rivalry and contact ones), up from two to five: race results, retirements, comebacks, titles won and lost, leading and chasing the championship, battles (clean or heated), rivalries, running duels and contact (owning it, denying it, forgiving it or not).

## 5.3.3

- **Your quotes are never cut off mid-word.** An interview's headline takes the first sentence of your longest answer; when that's too long, it now stops at the first comma, semicolon, colon or dash, and failing that at the last whole word, with an ellipsis (it used to stop at 80 characters, wherever that fell). Headlines saved before are put right too. On the quote graphics, a long quote gets smaller text until it fits whole, and so does a long headline.
- The "In the pen" quote is cut at the end of the first sentence, as meant (it was cutting at the first "s" after a full stop).

## 5.3.2

- **Your fastest lap is the one compared.** The fastest lap head to head could leave out your quickest lap for a slower one, for two reasons. After the flying-lap option (or leaving the garage), F1 25 can flick its pit flags on for a moment out on track at full speed, and a lap with one of those was dropped as if it had been through the pits (it kept those laps out of the ERS profile too): the pit flags now only count below 90 km/h, the speed of a pit lane. And a flying lap the session ended on as it crossed the line, or one followed straight away by Return to Garage, never saw the next lap start, so it was never kept: it now is, when it was recorded from line to line and the game has it as a finished, valid lap.

## 5.3.1

- **More pictures come with Pitwall.** Full-body pictures of 22 drivers, each team's default driver (10 teams), the default driver, both championship trophies and F1's logo for the graphics now come with the app, with the latest driver photos, team logos and cars (APXGP's logo and car among them). Pictures you've uploaded or removed are kept as they are.
- **Default buttons.** Every picture that comes with Pitwall can be put back with Default once you've changed it: a driver's photo or full-body picture, a team's logo, car or default driver, the default driver, the trophies and the logo. Removing one of them keeps it removed until you do.

## 5.3.0

- **Keep your teams, or follow the real grid.** F1 25 never moves on to 2026's grid, so from 2026 a new season keeps the teams the last one ended with (and their drivers, with the moves you've signed) unless you choose the real grid on the Next Season tab ("Follow the real 2026 grid": Audi and Cadillac in, APXGP out). There's no real grid to follow from 2028. The real calendar is still used where there is one. Careers that start in a past year follow the real grid up to 2025, and a Real Season or a real driver's career always does.
- **Add or remove teams.** On the Next Season tab, take any team off next season's grid (its drivers become free to sign) or add one: a classic team (Lotus, Brabham, Tyrrell, Jordan, Minardi, Benetton, Brawn and 17 more, back to Cooper in 1950), any team from 2016 on, or one of your own (name, short name, main and second colour, base, engine and logo). Its seats start empty. In Settings you can do the same for the season you're in: a team joins from the next race, and one that has already raced can't be taken off. Seats in Settings can now be left empty.
- **New teams are breaking news.** A team added on the Next Season tab gets a story ("Lotus returns to the grid in 2028, its first season since 1994") and a graphic like a driver's or a track's: its main colour for the banner, its logo large on its second colour (its short name where it has no logo).
- **Bring back a legend.** Adding a driver can start from anyone on the all-time leaderboard who stopped before 2016 (Senna, Prost, Clark, Fangio…). The driver is that driver: same record and leaderboard row (Senna: 161 starts, 41 wins, three titles), a signing is a comeback ("makes a sensational F1 comeback", their last race and how long ago), never a debut, and Pitwall won't retire them for their age.

## 5.2.0

- **Driver of the Day is a vote.** The fans' vote comes from the race ratings, leaning hard towards the best drive (each point of rating is worth 3.3 times the votes), so a 10 on its own takes around 45% and drivers on the same rating split it. The Driver of the Day story, its graphic ("46.4% of the vote", next in the vote) and the Fan Voice list show each driver's share of the vote; a tie says so. The ratings themselves, and who wins, are unchanged.
- **Track announcements get their own graphic.** A track new to the calendar, a new deal, an extension or a deal cut short has a breaking-news graphic like a driver's: framed in the main colour of the country's flag (white and black left out, so Japan and Germany are red), the flag faded behind the circuit's outline, drawn in the frame's colour, with the circuit, the Grand Prix and the news.
- **Calendar news comes out over the season.** Once you announce next season's calendar, each new venue is announced on a weekend of its own after that, and the full calendar on a weekend after the last of them. A deal for a track on this season's calendar is announced on that track's race weekend (your Brazil extension at the Brazilian Grand Prix); any other deal on a weekend after it was made. The weekends are picked at random but never move, and a story waits until its weekend's race is run. A calendar announced after the last race still comes out at once.

## 5.1.4

- **The stop verdict counts the places a stop gives away.** Each lap you could have stopped on now counts the cars you'd have come out behind that weren't stopping themselves, and the time to get past them at that track: one at a time, likelier the fresher your tyres are against theirs, held up a few laps when a move doesn't come off (losing your pace advantage once a lap, not once a car), and let through when a car ahead stops. An early stop that drops you into the pack now costs what it should; a stop when everyone stops costs nothing extra. The verdict says how many cars each stop would have come out behind.
- A tyre's race pace in the debrief no longer takes in a short stint of very slow laps (after an incident at the start, say), which could make a stop look over a thousand seconds out.
- **Strategy bars to scale again.** A car that never started (no laps) has its tyre stint ending on "lap 255" in the game's data, which stretched every bar in Strategy & penalties to 255 laps and squashed the real race into the first fifth. Such a car is left out of the scale now.
- **Each safety car on its own in the strategy debrief.** The stop chart shaded everything from the first safety car lap to the last as one period; now each safety car or VSC has its own band (labelled VSC for a virtual one).
- **What a stop under the safety car would have cost.** The stop chart marks each lap under a safety car or VSC with a yellow dot, at the cheaper stop, and the verdict says when one of them would have beaten both the best green-flag stop and yours.

## 5.1.3

- **Projected finish in a live race works again.** Since 4.2.2 a live race (not a replay) ran none of its simulated races, so the projection showed P0 (best case "PInfinity") and the strategy call had no odds to weigh one plan against another; it fell back to the quickest plan every time. Both work as they should again.

## 5.1.2

- **Sprint weekends on the calendar graphic.** The announced calendar marks each sprint weekend with a Sprint tag.
- An added track's country shows in capitals like every other, straight away (it waited for a restart, or longer).
- **One story for a new venue and its deal.** A track new to the calendar gets one breaking story with its contract in it ("F1 to race in Portugal on a 5-year deal"), not a second one for the deal.

## 5.1.1

- **Add a track from the World Map.** Adding a track now starts from any circuit on the World Map that isn't in Pitwall yet (Kyalami, Estoril, Magny-Cours, Watkins Glen, Jacarepaguá and 40-odd more): it fills in the circuit, city and country, the latest race's laps, its first Grand Prix and a few words on its history, and for 39 of them the real lap length, the outline and (from 2004) the fastest race lap. Change anything before adding it. The World Map then links that circuit to your track.
- An added track that isn't on the calendar is titled by its Grand Prix's name, not its city.

## 5.1.0

- **Single weekend: any track, sprint or not.** Pick any circuit (that year's, any other current or former one, or one you add), and whether it's a sprint weekend (it starts as the track's own calendar has it).
- **Add a track.** From Single weekend, Circuits, or the calendar in Settings or Next Season ("+ A new track…"): the Grand Prix's name, the circuit, the city and country, race laps, lap length, corners, its first Grand Prix and a few words about it, as every built-in track has. It joins Circuits and the calendars of every save. Its outline comes from practice the first time you drive it with telemetry on, and Pitwall learns which F1 25 track it is from that first session; both are kept for every save, and the outline shows wherever track maps do.
- **Nationality and country lists.** Your driver's nationality (a new career and the profile), a new driver's nationality (now asked for) and a track's country are picked from a list you can type into.
- A new save no longer offers recordings from your other saves to log: only those made since it began and not logged in any save.

## 5.0.4

- World Map: a long list (a country's drivers or circuits) squeezed the Overview, Circuits and Drivers tabs out of sight. The header and tabs now keep their size, and only the list scrolls.
- World Map on a phone or narrow window: the map fits the screen (it ran past the bottom), the tabs share the width, the header is compact, and the zoom buttons move out of the panel's way.

## 5.0.3

- **The Android app stops asking to update.** The app and the computer each fingerprint the interface to see if they match, from the same files in name order, but sorted them differently (the Android build ignored hyphens, so 13b-debrief came before 13-live-race), so since 3.39.0 they never matched and the app updated over and over. They now sort the same way. Update Pitwall on the computer first; the app then updates once more and stops.
- The Android app now includes the World Map's files.

## 5.0.2

- **World Map: smooth, and zoom.** The globe was drawn at about 20 frames a second (46 ms a frame), so it turned in fits and starts. While it moves it's now drawn from coarser country shapes, in a few batches, leaving out the far side (about 7 ms a frame), and the detailed shapes come back once it settles. A drag carries on turning with the speed you let go at, a picked country is turned to with a gentle ease, and the globe glides aside for the panel instead of jumping. Zoom with the mouse wheel (or a pinch on a trackpad) or the + and − buttons; a picked country is zoomed to fit (close in on Belgium or Monaco, the whole of the United States).

## 5.0.1

- Real season: when the results service turned a request away partway through a look (too many requests at once, or no connection), the rest of the season was taken as not run yet, so the season could stop part of the way through (at Belgium, say) until the next look 20 minutes later. A look that's held up now keeps what came in and tries again a minute later, from where it stopped.

## 5.0.0

- **Follow the Real Season.** A save that's always there beside your careers and follows the real Formula 1 season with nothing to do: every real season since 2016, then this year's as it happens. Pitwall looks for new results when it opens and every 20 minutes while it's open (from the Jolpica F1 API) and keeps them in the save, so the season is there offline too. It has the pages that read a season (Season, Standings, Head to Head, Drivers, Teams, Circuits, the World Map, the Hall of Fame and Records), with no driver of yours in it. Switch to it from the save list in the sidebar.
- **Single weekend.** New Career now offers a single weekend: one F1 25 weekend outside any career (the game's Grand Prix mode). Pick a year from 2016 to 2026, a driver from that year's grid and one of that year's tracks. Only Current Weekend (with Live Race and the debrief) and Settings are there, and Live Race and the debrief leave out the championship.

## 4.9.0

- **World Map.** A new page with a globe of Formula 1. Drag to turn it. Every country is dark except those with a part in F1's story (a circuit, a driver), in your theme's colour, and every circuit a world championship race was held at since 1950 is a marker. Click a country (or a circuit) and the globe turns to it and moves to the left, with the country on the right:
  - Overview: what the country means to F1, written from the record (Grands Prix hosted, circuits, drivers, wins, world titles) and your career.
  - Circuits: each one with its years, Grands Prix, most frequent winners and last real winner, plus the circuit guide's details and the races held there in your career. A country with one circuit shows it straight away.
  - Drivers: every driver from the country since 1950 with your career, in the all-time leaderboard's style, with its own export.
- Stories: milestone numbers (a 100th start and the like) get their big-number graphic again.
- Debrief stint charts: lap times on the axis read to a tenth.

## 4.2.2

- **Race Replay plays smoothly.** The strategy odds on the replay's dashboard were worked out all at once every five seconds of race time (up to a tenth of a second, a stutter about once a second at speed). They're now worked out in the background, a few races at a time between frames, the last odds standing in meanwhile, and the dashboard is rebuilt after the frame is drawn, not in it.
- **No gap spike after a pass.** Just after a pass (for the lead most of all) the game sends a small negative gap, which read as 65 seconds for a moment. It's now taken as level when read, and in recordings made before, a gap that jumps and comes straight back within three seconds is smoothed out.
- **Hall of Fame: champions' stories written from the career.** Every champion with a title in your career gets it written into their story: the title's number and team, how many races they won, a rookie's title (and who else ever did it), a title settled on countback (no real title ever was), how many rounds were left when it was settled, titles in a row, and the records that came with them. Your own card is written from your career instead of your profile bio.

## 4.2.1

- Charts: the name tags at the ends of the lines no longer pile on top of each other when many lines end close together (the constructors' points with eleven teams). They spread evenly down the chart, on one line each when space is short.

## 4.2.0

- **Each stint lap by lap.** Every stint in the debrief's Grouping panel has a chart of its lap times and the set's wear together: lap times as a line (quicker at the top), wear as a dashed line in the tyre's colour on its own scale, and each lap's band faded in the colour the race timeline gives it (clean air, within a second of the car ahead, battle, safety car, pits). A lap far off the stint's pace keeps its band but is left off the line.

## 4.1.1

- Stories: moving into the all-time top five for world titles, or up it, is now a milestone with its list as a graphic, like the other all-time lists (further down, too many drivers share a number).
- All-time list graphics: the driver a story is about is always on it. Drawing level for tenth puts them first among those level, with an extra line for each driver they drew level with.
- Debrief, when-to-stop charts: smaller figures, laps as L15, SAFETY CAR in capitals sized to its band, and the best stop's label kept inside the chart. When your stop sits close to the best one, the two labels move apart instead of overlapping.

## 4.1.0

- **Charts in the graphics' look.** The lap-time charts (the debrief, a driver's lap view, the title by lap in race stories), tyre wear by stint and the season charts now look like the graphics: a dark panel, thick lines in each team's colour, bold condensed figures and a name tag at the end of each line. The text no longer stretches. The season charts mark every round with its country flag instead of a short name, so all of a season’s rounds fit.
- **Tables in the live standings' look.** The race pace by driver and by team, who stopped when, fastest sectors, strategy and penalties, the through-the-stop tables, the field's grouping and a real season's results now use the same boards as the live championship and the detailed standings.
- **The debrief knows the tyres you had.** The quickest strategy in hindsight is worked out on the sets you had for the race (the race's own snapshot from F1 25: at Mexico four softs, two mediums and one hard), so it no longer picks sets you didn't have. The when-to-stop charts only offer laps where neither set would have gone past 75% wear, from the wear each set had going in.
- Debrief: the through-the-stop tables sit under the charts, full width. A car that stops later than the comparison lap shows as yet to stop, and isn't counted as an undercut or overcut.

## 4.0.0

- **Every Formula 1 driver ever on the all-time leaderboard.** “Entire careers” is now **Since**, with the season to count from (1950 by default): every driver who started a championship race or scored since 1950, from the real results, plus your career. Since 2000, say, counts only what each driver did from 2000 on.
- **Leaderboard filters.** Each figure can be limited to a range (between 20 and 100 starts, at least 10 wins), and the export says which filters it used. The list shows the top 100 that match.
- **All-time lists in the stories.** A driver moving into the all-time top ten for wins, podiums, poles, starts or points, or up it, is a milestone (who they passed, or drew level with), with that list's top ten as a graphic, the driver outlined in gold. Taking the lead is a record, as before. Titles aren't followed: too many drivers share a number.
- **Debriefs tab.** Current Weekend has a Debriefs tab with every race and sprint of your career, picked by season and round, so a debrief no longer goes away when the next weekend starts.
- Leaderboard graphics: drivers level on the figure share a place.

## 3.39.0

- **Strategy debrief after every race.** A new panel on the race's debrief shows how each choice played out, from the race's own laps:
  - When to stop: each lap you could have stopped on, from your pace and fall-off on each tyre in this race and the track's pit loss, against the stop you made (a stop under the safety car counted at its cheaper loss).
  - Through the stops: the order around you before and after each stop, the gaps, and any undercut or overcut won or lost.
  - The forecasts against the race: wear and fall-off a lap from practice against what the race showed, so you can see when the strategy was working from bad numbers (at Shanghai the hards wore 2.3 times faster than forecast).
  - In a wet race: each change between slicks and inters against the lap the other tyre first ran quicker across the field.
- **Grouping.** A new panel for how consistent you were in clean air, stint by stint, as in shooting: every lap coloured by whether it counts (clean air, within a second of the car ahead, battle, safety car, pits), each stint's group (one standard deviation from its own fall-off line), its spread and its flyers (laps more than 0.6 s off), and the field ranked by grouping.
- The debrief no longer shows the energy deployed or the time off the best race on your pace.

## 3.38.0

- **Live constructors' championship.** Live Race and Race Replay now show the constructors' championship as it stands under the drivers', in the same style and by the same rules: both cars' points as they run, the five teams around yours, and on a weekend the title can be decided, the top five with the verdict. A team in a position to win it shows its badge, and when it's won, a constructors' champions card.
- Career Stats: the leaderboard graphic runs wider with each figure past three (up to 1488 px wide with all six), so names and driver pictures are no longer cut off.

## 3.37.3

- Live Race: in a race resumed from a save, or one Pitwall was opened partway through, your stints so far are now taken from the game's own tyre history. Before, a stop made before the resume was shown on the lap the race resumed, on the tyre you were on by then (Mediums then Hards read as Hards then Hards), and the strategy was worked out from that.
- Live Race: a safety car or VSC that came out before a save was resumed is now known from the game's own record, so its slow laps are no longer read as a wet track. At Shanghai a race resumed under the safety car was told to box for inters on a dry track with no rain forecast.
- Weather call: with nobody on inters yet, slow laps on slicks only call for inters while rain is falling.

## 3.37.2

- A race saved and quit in F1 25 is now kept exactly as it stands when Pitwall closes, along with its recording for Race Replay. Before, the last 30 to 60 seconds before you quit could be lost (an overtake, a penalty, a gap in the replay) if Pitwall was closed before the race was resumed.

## 3.37.1

- Stories: a battle between two cars that both retired no longer gives a made-up finishing place ("Piastri ended up 99th"). A fight for the lead that neither car finished is told as one with no winner.
- Race reports: "lights to flag" is kept for a win led from pole on every lap. A pole-sitter who won after losing the lead now gets "turns pole into a win".

## 3.37.0

- **Races the game never sent can be logged from the recording.** After a retirement, F1 25 can simulate the rest of the race and show its results without sending them. The race is still recorded, so Current Weekend and Race Replay now offer to log it from the recording: every lap time, stint, tyre wear and fuel up to where the data stopped, in the order at that point. You then put the final order right from the game's results screen by dragging the race's results.
- Results from F1 25 that haven't been logged yet are now kept on disk, so one that arrives just before Pitwall closes is logged when it opens again.
- **Retirements rated on the race they were having.** A driver who retires is now rated on where they were running a lap before they stopped, pulled toward where the car belongs the earlier it came, and counted for as much of the rating as the share of the race run. A big lead counts like a dominant win, up to 9.0. Before, a retirement was rated on qualifying alone, 4 to 7.
- Stories: a driver who didn't start, or was disqualified, is now told as such instead of as a retirement.
- Fixed: the fastest-lap head to head drew a braking zone across the start/finish line with a negative width.

## 3.35.0

- **Better weekend forecasts.** I re-ran the qualifying and race forecasts on your 19 played 2026 weekends against what really happened. Practice on its own spread the field about twice as wide as it really was, and made you look 1.2 s quicker in qualifying than you turned out (0.8 s a lap in the race; everyone else within 0.04 s).
  - Each driver's gap to the field is now 30% their practice gap at half size and 70% their actual gap over their last 10 weekends, in qualifying and race pace separately.
  - A driver who has changed teams (or a rookie) goes by their new team's recent form: the car they'll have.
  - The qualifying forecast's typical miss falls from 0.65 s to 0.49 s, and race pace from 0.57 s to 0.35 s a lap. The team and driver race-pace boards and the race forecast all use it.

## 3.34.7

- **ERS normalising re-measured.** On every practice run since 3.4 (26 runs, 155 laps), each extra kJ deployed took 0.55 ms off your lap, with the tyre age and fuel held. That's up from the 0.35 ms used since 3.14.2. Practice fall-off now matches the races a little better: 0.099 s a lap off on average, against 0.104 s. The AI's laps get their own figure, 0.06 ms a kJ, measured the same way on 220 runs: their deployment barely changes their lap time. Your Australia hard run, which got quicker as you used more ERS, now comes out almost flat.

## 3.34.6

- Practice runs: the fall-off and pace are back to exactly what 3.34.4 measured. The wider 5% window from 3.34.5 was no more accurate against the 2026 races (0.106 s a lap off against 0.104), so the fit is back to laps within 2.5% of the run's best. The lap count stays: laps within 5% still count towards the run, so a Race Pace programme's five laps still show as five.

## 3.34.5

- **Practice runs count every lap.** A Race Pace programme's five laps now count as five, where usually only four did:
  - The fall-off is still fitted without a warm-up first lap or a lap well above the run's trend (traffic, a mistake, a stuck Straight Mode), but those laps count towards the run.
  - Laps within 5% of the run's best now belong to it, up from 2.5%. A soft that wears hard really is 2-3% slower by its fifth lap, and those laps had been dropped.
  - 23 of your 24 five-lap runs now count all five.

## 3.34.4

- **Tyre paces in order.** A soft measured no quicker than the medium (or a hard no slower) is put back by the gap between tyres that were measured in order. That's the other side's soft-to-medium gap (the grid's, or yours), else the hard-to-medium gap, else 0.4 s. The measured time stays, in a note under the pace. At Las Vegas 2026 your soft had come out 0.30 s slower than your medium. It's now 0.624 s quicker, and the plan uses it.

## 3.34.3

- Practice long runs are measured better:
  - **Stints split by the wear.** A lap the game logs on the new set but whose wear carries on from the old one now counts with the old set. Australia's fifth soft lap had been counted as the mediums' first.
  - **A slow lap no longer ends a run.** One or two slow laps (traffic, a mistake, a stuck Straight Mode) are skipped and the run carries on. Three in a row, a cool-down, still end it.
  - **A slow first lap is left out.** A first lap well off the next while the tyres come in no longer cancels the fall-off of a run of four laps or more.

## 3.34.2

- **Retirements can be taken back.** A driver who announced a retirement and then signs a new deal in the same season (a new contract, or a move) now stays on the grid for next season, and the press runs it as a U-turn ("BREAKING: Two-time world champion Alonso unretires").
- Transfers for next season now start from next season's line-up, so a seat left empty by a move already signed (yours included) counts as free: a driver can take it without replacing anyone.

## 3.34.1

- Pre-season graphics: long headlines ("The road to Abu Dhabi starts now") no longer run off the edge or crowd the drivers. A headline now shrinks until it fits its lines, and the team-colour style keeps its headline to two lines on the band.

## 3.34.0

- **Pre-season quotes.** Before round 1, 10 to 15 drivers and team bosses have their say, based on last year. The champion goes for another (or a third in a row), the runner-up wants to finish the job, a first-title chaser trusts their car, movers talk about their new colours, team-mates who were close want to settle it, midfielders hunt podiums, and rookies and returning drivers make their case. They come as a few stories (the title contenders, team-mates, new colours, the midfield, new faces, around the grid), each with a quote graphic. The title contenders share one graphic, three side by side.
- The season preview and the quotes now sit under Pre-season in Stories instead of inside round 1. Round 1 gets its own preview: who won there last, the most successful driver there, and the champion's and the favourite's record at the track.
- Fixed: quote graphics, and the pole and winner graphics, had lost their driver pictures in 3.33.0.

## 3.33.0

- **Pre-season graphics.** The season preview now comes with three graphics, as if from three different outlets, each in its own style with its own headline. There are six styles: the favourites' lineup, the champion's shadow, a paper magazine cover with the champion's car in greyscale, team-colour panels, minimal gold, and start lights with the champion's car. There are 13 headlines ("Who will reign in F1 2027?", "Can anyone stop Jordaan?", "A new king in 2027?" and more), each used only when it fits the season. A season keeps its picks.
- Stories: Driver Ratings are now the most recent story of each weekend, at the top, unless a title was won that weekend. Then the world champion stories sit above them.

## 3.32.0

- **The title, lap by lap, as a graphic.** The race-report and final-race stories now get a proper graph graphic instead of the small chart. On a weekend only one driver can win the title, a faded gold line shows where they need to be to be champion (their rivals' best plus everything left after this race). It moves as the running order changes, and their line turns gold while they're on or above it. In a final-race decider, the graph shows the championship order lap by lap instead, with whoever is champion on the road drawn in gold.

## 3.31.0

- **Season preview article.** Before round 1, the stories open with a proper preview in paragraphs: where the season starts (the champion's defence, who won there last and how many times), how last year's titles were won, the winter's moves ("Sainz in Williams blue…"), rookies, returns and drivers gone, the calendar's new, returning and dropped races, and the five favourites on form, with the title number each of the top three is going for. It keeps the picture from before the first race.
- **A better title forecast.** The projection now weighs every race of this season and last, the latest counting most (a race's weight halves every 5 races back), 70% the driver's own results and 30% his team's. Backtested by re-predicting every season from 2017 to 2025 after each round, the top ten's final points are 30 points off on average, against 36 for the old last-5 average and 33 for a 60/40 last-5/season mix. Over the first five rounds: 52 against 64.
- Dashboard: the champion's points box in the drivers' and constructors' standings turns gold once the title is won.

## 3.30.2

- **Dashboard: the title in gold once it's yours.** When you've won the drivers' title, P1 in the Championship tile and your points turn gold, as in the standings and stories, and Predicted finish reads "Champion" in gold.

## 3.30.1

- **Titles count the moment they're won.** Wrapping up the drivers' or teams' title with rounds to spare now puts it straight into the Hall of Fame, Career Stats, driver and team profiles and head-to-heads, instead of waiting for the last round. Final positions below first still count once the season is over.
- Stories: the teams' "champions in … if" box gave a finishing place for a team ("Mercedes finishes Pundefined or higher"). Teams are measured in points, so it now gives the points they need and what each rival can score at most ("43 points (1-2): Ferrari no more than 2, McLaren no more than 31").

## 3.30.0

- **Live Race on your phone or tablet.** While the computer receives a race from F1 25, the linked phone or tablet now follows it live on the existing Wi-Fi link: the same Live Race screen, updated every second. A device that opens Pitwall mid-race gets the race as it stands straight away, and picks the feed back up by itself if the link drops. Live Race opens by itself on the device when the race starts, like it does on the computer.
- The computer still saves everything the race teaches, like pit losses and how hard it was to pass. A device following along doesn't save them a second time.
- Live Race at phone width: the lap box now sits above the race name and weather instead of beside them, so nothing runs off the screen.
- The Android app needs updating once to get this. The new version comes with this installer and is offered from the computer as usual. Pitwall opened in the phone's browser updates by itself.

## 3.29.1

- **The dry plan no longer reads rain as tyre wear.** Laps where the whole field on slicks is more than 2.5% off dry pace are left out of the fall-off. In São Paulo the slicks slowed by 10% as the rain came, and the plan took that as wear and moved your stop for mediums earlier.
- **The weather line has its own stops.** It used to start from the dry plan's next stop, so it showed a medium stop before the inters and its lap labels landed on the wrong stops. It now starts from the set you're on and runs to the inters. A dry stop that would come just before them is dropped when your tyre can make it to the switch.
- Before there's wear to go on, inters are taken to last about 45 laps, not 30. In São Paulo they wore about 1% a lap once settled. The weather line no longer adds a second set of inters for a stint they'd easily last.

## 3.29.0

- **Wet-weather calls rebuilt, checked against São Paulo.** The call now goes by the trend: slicks losing 2% a lap as the rain builds get the box call for the lap they'd be slower than inters, not once they already are. In São Paulo it now calls inters at the end of lap 30 and slicks on lap 58 (you stopped on 30 and 59). Before, it never called inters at all, and told you to go back to slicks a lap after you'd switched.
- The pace of each tyre group leaves out laps in and out of the pits, behind the safety car, and laps only the leaders have finished. A car that has just stopped no longer has its last laps on slicks counted as inter laps. Right after your own stop, going straight back needs a clear case.
- **Live Race strategy on inters and wets.** It no longer goes blank: it runs the set to the flag and tracks the wear, and says when a second set of inters will be needed.
- **A second strategy line for the weather.** When rain is forecast or falling, a second bar under the dry plan shows what the forecast suggests: when inters go on and when slicks come back, each with a window of laps, and any extra set of inters. It's a guess from the weather. With no rain expected, there's only the one line.
- Race Replay: clicking a moment no longer scrolls the list of moments back to the start.
- Race Replay: The Field now fades exactly the cars the track map hides, whether from a moment, Top 10, Near me or your own picks. Everyone brings them all back, so the separate Show everyone button is gone.

## 3.28.1

- Forecast, On current form: when a weekend can decide the title, the predicted champion now shows as their whole cutout, about half the table's height, standing to the left of the verdict with no backdrop, instead of a cropped portrait running the full height of the table. Live Race keeps its head-and-torso picture.

## 3.28.0

- **Race Replay: key moments.** Under the play controls, pick a driver and their race's moments line up: pit stops, overtakes made and places lost, retiring, setting the fastest lap, and the finish (or the win). Safety cars and VSCs show for every driver. Click one and the replay goes to 15 seconds before it and plays, with only the drivers involved standing out in the field and on the track map (Show everyone brings the rest back).
- The same moments are marked on the timeline above the slider, coloured by kind (blue pit stop, green overtake, yellow place lost, red retirement, purple fastest lap, gold finish, bright yellow safety car), and each mark can be clicked.
- A pass that flips straight back within 5 seconds, or a safety car that flickers on and off, is left out: that's the timing, not a moment.

## 3.27.2

- **No pit call on a fresh tyre**: the strategy won't call a stop before the tyre has worn 10%, unless a safety car, VSC or red flag makes the stop cheap. Before, it could call you in from the start and change its mind later.
- **Tyre wear never comes out at zero or less**: a compound whose practice wear measured flat or negative (a run on a used set, or noise) used to look like it would last for ever, which overstated the hards' life about threefold in São Paulo. It now takes half the wear of the next softer compound, so the hard can be half of the medium's half of the soft's.
- Live Race, Compact: the position tile is the full size again.

## 3.27.1

- The tyre markers in Live Race (and anywhere else a tyre shows as just its letter) are round circles instead of ovals.

## 3.27.0

- **Wet weather calls in Live Race.** Pitwall compares how far off dry the cars on slicks and on inters are running, lap by lap, and calls the change: "Box for inters: they're 3.6 s a lap quicker", "Box for slicks", full wets in standing water, or a heads-up when the forecast says the switch is coming ("inters likely in about 10 min"). It weighs the time a change wins back against the pit loss for the laps left. The call shows as a banner and in the compact tiles.
- **Each track learns its own crossovers** from every race recorded there: the slick slowdown and rain at which inters became quicker, and the way back. Races recorded before this are read once, so your São Paulo race (inters at slicks about 11% off and 60% rain, slicks back at inters about 15% off) is already in. Tracks without wet data use a default built from it.
- **Red flags**: the game's red flag shows in the lap box, and a red flag is a free tyre change in the strategy. A race restarted after a red flag keeps its grid and qualifying order.
- **Live Race head**: the lap and safety-car box with the race, the weather now and the next half hour, the slicks and inters pace and the weather call beside it, in Full and Compact. The separate weather card and the full tables are gone.
- **Automatic overtaking difficulty** is one setting for every track now, so it stays on (or off) from weekend to weekend.

## 3.26.0

- **Flashbacks, properly this time**: the game winds a flashback back gradually as you pick the moment, and Pitwall was folding that rewind into the lap. Now anything behind the furthest point you reached is wiped as it's rewound and driven again, so the fastest-lap traces and your ERS profile hold the lap as you finally drove it. Race replays drop the flashed-back part of every recording, not only older ones.
- **A race or qualifying saved mid-session and carried on later is one session**, not a new race. The game gives the resumed session a new id but keeps its session link, and Pitwall now joins the two: contact, penalties, passes, wear, fuel, safety cars, fastest laps and the real starting grid carry on, even if Pitwall was closed in between (what it has gathered is kept on disk while a session runs). Qualifying is no longer reordered to where you were when you saved, and the race replay carries on in the same recording.
- **Live Race and Race Replay: Compact or Full.** Compact puts everything on one screen: position, gaps, tyre, projected finish, fuel and a pit-now rejoin as small tiles, the strategy in a line, the battles side by side. Your choice is remembered. The ERS card is gone from Live Race.
- **Race Replay shows the live championship** beside the driver's dashboard, and it's the championship as it stood going into that race (with that weekend's sprint), not as it is now. Live Race uses the same.
- **Title Forecast and Live Race verdict**: a full-body picture shows head and torso instead of the legs.
- **Dashboard**: the drivers' and constructors' standings side by side, then goals and recent results, then the teammate battle, rivalries and latest graphics, so there's far less empty space.

## 3.25.1

- **Flashbacks rebuild the lap instead of losing it.** What you drove after the point you flashed back to is thrown away and replaced by what you drive next, in the fastest-lap traces and in your ERS profile, even when the flashback takes you back across the line into the lap before. A lap that went invalid before the flashback counts again if the game clears it (you flashed back to before the moment it was lost).
- **Flying-lap starts count**: a session started on a flying lap (no out-lap) gives a fastest lap from that first lap, and practice long runs include it instead of always skipping the first lap of a run as an out-lap. A real out-lap is still left out, because it's far off the run's pace.

## 3.25.0

- **Race Replay has two tabs: Race replays and Fastest laps.** Fastest laps lists every weekend Pitwall recorded laps from the game, kept for good: the track and circuit, how many drivers have a representative lap (recorded in full, line to line), and the quickest one. Open a weekend to compare any two drivers' quickest laps corner by corner, long after the weekend is over.

## 3.24.8

- **Fastest lap head to head**: a corner you brake for now has a band across the whole dip in speed, from where the braking starts to where the car is nearly back up to speed, instead of just the apex. Fast corners without a real dip keep a narrow band.

## 3.24.7

- **Fastest lap head to head, corners**: every apex counts, so a long sweep with two apexes is two corners and the little kink before the main straight is found too. The bands on the graphs are wider and touch where corners are close together, shaded in turn, and a run of corners at the same speed shares one label across them ("HIGH SPEED" over 11, 12, 13). Corner numbers shrink to fit narrow bands.
- **Laps are recorded twice as finely** (every 25 m instead of 50 m), so tight sequences like Baku's castle (10 and 11) come out as separate corners. Laps recorded before this still work, slightly less precisely, and give way to new ones.

## 3.24.6

- **Fastest lap head to head, corners**: corners now come from the line on the map, wherever the direction changes sharply, so fast sweeps count as well as the slow ones you brake for, and a chicane is two corners. How sharp a bend has to be is tuned to the circuit's official number of corners (Baku: 20), so the numbering follows the real one closely. Every corner is numbered on the map, outside its bend, and gets its own band on the graphs; corners that run into each other share one.

## 3.24.5

- **Fastest lap head to head**: the cars glide round the map instead of jumping from point to point, and keep their place when the page redraws. The speed and gap graphs are smooth curves, with every braking zone marked and numbered (corners straight after one another share a zone, as on TV) and labelled low, medium or high speed. The map's line is closed at the start/finish, with the timing line drawn across it.
- **Laps recorded properly**: each car's lap is now followed as it's driven and only kept if it ran from line to line on track. Before, two runs in a session could be mixed into one lap, which made cars jump and flicker. Laps saved that way are left out, and replaced by the next whole lap. A note under the graphs says only laps recorded in full are fair comparisons.
- **Flashbacks**: when you flash back, the contact, penalties, passes and damage after that moment are taken back, so a crash you undid no longer turns up in the stories. Race replays drop the part you flashed back over and play on smoothly, and recordings made before this (your Monza race) are cleaned the same way when they open. A lap with a flashback in it keeps only the part you finally drove.
- **Dashboard**: the Form chips wrap instead of clipping "DNF" in a narrow window.

## 3.24.4

- **Transfers, the grid cards**: a driver who has signed for another team next season shows "Joining Red Bull" (in that team's colour) instead of the contract with the team they are leaving; one released shows "Leaving for 2027". Drivers without a signed move keep "Final year" or "To 2028". The card's tooltip says the same ("Joins Red Bull Racing for 2027, until the end of 2028").

## 3.24.3

- **A season preview for round 1**: Formula 1 returns, how last year's title was won (a three-way fight at the death, a final-round showdown, or sealed with rounds to spare), the champion's defence (or a new champion to come, if they've gone), who came closest and the other champions on the grid. Its graphic leads with the defending champion, then home drivers and other champions.
- **Team standings graphic**: with eleven or more teams the rows get a little shorter, so the last one never runs into the "Points after the … GP" line.

## 3.24.2

- **Head to Head graphic**: the figures at each end stay inside the image.
- **Performance, teammate comparison**: each team in a block in the middle, a driver either side, and the bar between them split in two: qualifying on top, race pace below, each growing towards the quicker driver by how much quicker. The quali wins, gaps and how many sessions and races counted are all still there.
- **Race previews stay** in Stories for every round, each told as things stood going into that weekend, and their graphics keep the drivers picked from that weekend’s field.

## 3.24.1

- **Constructors’ standings, Simple**: the two drivers on each team card are larger, cropped at the waist, and stand apart: the lead driver in front, the teammate a step behind and to the right, both clear of the team’s name.

## 3.24.0

- **New story graphics**: pole (team colour, two white bars, "POLE" across the driver), race winner (two white lines at the top, the name spread over "WINNER", "FIRST WIN" for a first), race preview (home drivers, then title rivals, the champion and other champions, in front of the host's flag with the Grand Prix's name glowing in gold), the calendar (new venues outlined in yellow, the round-by-round text folded away), breaking news for signings, extensions, exits and retirements ("BREAKING · X to retire at the end of the 2026 season"), framed in the new team's colour (or the current one's) with diagonal texture and the team's logo in the triangle, records and milestones, and quotes: contact, battles and wheel-to-wheel rivals put both drivers' words on one graphic; your interview and the media pen show the headline quote.
- **Points graphs**, landscape and flat, names and points only: the title decider (everyone still in it), the season review (the top five, or everyone still in it three rounds from the end) and title-rivalry stories (the gap to the leader over the last five races).
- **Permutations**: the finishes that win it whatever happens fold into one row ("P3 or higher") with "NORRIS IS CHAMPION" across the rivals in the team's colour; "+FL" in fastest-lap seasons. A team's pair stands lead driver in front, teammate a step behind.
- **The story logo recolours itself**: red on most graphics, white on the winner graphic, one upload for all.
- The constructors' standings graphic shows every team.
- **Default drivers**: each team page takes a full-body "default driver" in its kit, and Settings → Story graphics a default driver for anyone else. A driver without a picture uses their team's, then the default. Full-body pictures also give drivers without a photo their headshot, so one upload covers both. The constructors' Simple standings cards stand both drivers in full body.
- **Live Race**: F1's lap counter with the safety car / VSC box under it; the championship as it stands in F1's style, always five rows with team logos, the points gained this race and the gap to the leader. On a title weekend it shows the top five with the driver who'd be champion and the verdict ("As it stands: X will be world champion" or "The fight goes on to …"), and scrolls down to your car for five seconds when it changes place. Rows slide past each other as places change. A gold champion card at the flag. Projected finish is its own block. Overtaking difficulty can adjust itself from the passes in your races at each track.
- **Fastest lap head to head** on Current Weekend: any two drivers' quickest laps of the weekend, the map coloured by who was quicker where, both cars starting together on it, the speed trace and the gap through the lap, and full throttle / braking / cornering shares. Pitwall now records every car's speed, throttle, brake and line through the lap while it's connected to the game.
- **Dashboard**: the standings in the Simple look (no cards), the constructors' standings, the teammate battle as Head to Head bars, and the last five graphics from Stories in place of "Latest from the paddock".
- **Season**: the next race across the top of the page. **Starting a new season** no longer asks where you drive when a move is already signed; it has tabs for the grid (make transfers for any driver, as on the Transfers page), the calendar and your goals. A calendar never announced, or changed since it was, is announced when the season starts.
- **Standings, Detailed**, and the **Forecast**, in the live championship's look, with all the same columns. Before a weekend that can decide the title, "On current form" says whether it predicts the title there or the fight going on.
- **Current Weekend and Performance** use the practice results' look: team-colour rows with logos and photos, the bars inside, each opening the driver or team. Race and qualifying pace by round stay as they were.
- **Stories**: a filter for each race weekend.
- **Transfers**: the grid and contracts as F1's team cards (yellow: final year; black: retiring).
- **Career stats**: the leaderboard in the Simple look with every stat in red and drivers off the grid in grey; export the top 10 as an image, by the column you sort on, with the stats you pick.
- **Head to Head** draws an F1-style graphic of the comparison above the numbers.
- Fixed: removing a trophy picture in Settings did nothing.

## 3.23.0

- **Phones**: the Media page no longer runs off the side of the screen (the reputation meter and the quick answers wrap), and names on the Simple standings cards shrink to fit, whatever font you've uploaded.
- **Title permutations, fastest-lap seasons** (2019–24): the point for fastest lap is now counted, so a finish can need the fastest lap ("P2 with the fastest lap") and a rival's condition can be "P4 or lower, or P3 without the fastest lap". Constructors' tables count it too.
- **Permutations in words** fold the finishes that win it outright into one line ("Verstappen finishes P3 or higher: Verstappen is champion") instead of listing every place. Two contenders who can both be champion "can both" leave as champion, not "can all".
- **Records set by two drivers at the same race**: matching a record someone set earlier that weekend now shares it ("Hamilton and Vettel share a new record") instead of a second story saying one equalled the other; going past it the same weekend takes the story over.
- **Media**: no question is asked twice in a season (the defending-champion question comes once). New questions when a driver closes in or moves past you in the championship, when you take or lose the lead, when the title is won, and when it can be won tomorrow. **Post-sprint** interviews are a new session type. An interview story no longer repeats its opening line.
- **Driver type and media personality** are gone from new careers and Settings: they did nothing.
- **New careers** start on this year by default.
- **Race reports**: a winner who leads the championship, or is a world champion, can get a line saying so ("This is why Verstappen is a four-time world champion"). A champion comes first for the opening four rounds, the leader from round five. The old "showing why the title is theirs" line is gone.
- **Rivalries** are told without the workings showing: archrivals "just cannot be separated this season" rather than "title rivals for 9 of 12 rounds", and wheel-to-wheel rivals "keep finding each other on track" rather than "a third race running".

## 3.22.3

- **Standings open in Simple** by default; Detailed is one click away.
- The standings cards (drivers and constructors) use the drivers' headshots; the full-body pictures are for the story graphics.

## 3.22.2

- **You're quoted in stories too**: until you do a media session for a weekend, stories give you a line like everyone else's. After a session, your own answers replace them (the race report uses one of your answers, as before).
- The top driver's white outline in Fan Voice and the ratings graphic is no longer hidden under their photo.

## 3.22.1

- **The trophy fills the empty side** of a title graphic: when the drivers stand to one side (two looking the same way, or both straight ahead, as with a constructors' pair), the trophy fills the other, half cut off by the edge. When they stand across the middle, it stays in the middle, in front or behind them.
- **Standings, Simple**: once a title is settled, the champion's points on their card turn gold, as in the graphics.
- Two drivers with one looking straight ahead: the other stands on the side they look to, the pair centred.

## 3.22.0

- **Drivers are never mirrored** in the graphics any more: the way each one faces in their picture decides where they stand instead.
  - One driver looking left stands on the right, with the trophy on the left.
  - Two looking apart stand back to back; two looking the same way (straight ahead counts) overlap, the leader in front and larger.
  - With three, the leader stands in front and the others take the side they look to; more stand in a row as before.
  - Ratings, permutations and the Driver of the Day and Season cards keep the driver on the left, as uploaded.

## 3.21.3

- **Constructors' standings, Simple**: the top three teams' cards show both their drivers (full-body pictures cropped to the upper body, else their photos), with the logo over them.

## 3.21.2

- The title wording only calls out age for the youngest first-time world champion (and the oldest champion); the youngest-to-win-their-nth wording is gone, so a driver's title count and streak lead again.

## 3.21.1

- **Age** in the title wording: the youngest world champion (*Youngest world champion*, *History at 20*, *The youngest ever?*), the youngest to win their second to seventh, and the oldest (*Oldest world champion*, *Age is just a number*), against the record book and the career's champions.
- **A long wait of their own**: a title five years or more after a driver's last (*First title since 2006*, *Twenty years on*). A nation's long wait no longer counts the driver's own titles.

## 3.21.0

**3.21.0: titles that know their history.**

- **Drivers' title graphics and stories** now lead with what makes a title remarkable, worked out from every champion since 1950 (the Hall of Fame) and your career's:
  - records broken (*First eight-time champion*, *A record six in a row*) and equalled (*Record-equalling seven-time champion*);
  - a nation's firsts (*First Monégasque world champion*, *Carrying Monégasque hopes*), its second champion (*Second South African world champion*: counted by people, so Max's titles still leave the Netherlands one) and long waits (*First Spanish champion since 2006*);
  - the most successful driver of a nation, and a team's first champion or first in a long time (*McLaren's first champion since 2008*);
  - titles in a row (*Back-to-back champion*, *Four in a row*).
- The most remarkable fact leads, the next sits underneath; a title with nothing remarkable keeps the plain words (*Five-time world champion*). The champion's and the contenders' stories say the same in a sentence.

## 3.20.3

- **Constructors' title graphics**: the team's logo, huge and faded, behind its two drivers; in a two-team decider each pair stands together, back to back with the other (no logos there, to keep it clean). They use the constructors' trophy with the same versions as the drivers' graphics.
- **Constructors' permutations** show the team's two drivers standing beside the table, when they have full-body pictures.
- **Your logo in the app**: the logo uploaded in Settings → Story graphics (F1's, say) takes the place of Pitwall's mark in the sidebar and top bar.

## 3.20.2

- **Single-driver title graphics** (title weekends, contenders and champions) have two trophy versions as well: filling the right side, or even larger with its right half cut off by the edge.

## 3.20.1

- **Title showdown graphics** have two trophy versions, picked per graphic for variety: huge and half in frame, rising out of the bottom in front of the drivers, or massive and towering behind them.

## 3.20.0

**3.20.0: title showdowns, full-body pictures and trophies.**

- **Full-body driver pictures** (Settings → Story graphics, or a driver's profile): a cut-out, head to toe, with the way the driver faces in it. The graphics mirror them to face where they need.
- **Trophies**: upload the drivers' and constructors' championship trophies in Settings → Story graphics.
- **Title showdown graphics**: the contenders under their teams' glow with the trophy in front. Two stand back to back; with three, the leader stands in front, a little larger; more go left to right in championship order. It sits at the top of the decider's story, in place of the points list, with the standings along the bottom. *Two drivers. One champion.*
- **The contenders**: each contender in a decider gets a story of their season so far (wins, poles, recent form, what they're chasing) with a graphic of their own: *A fifth title awaits*, *History awaits*, *An historic eighth awaits*.
- **Title weekend graphics**: when one driver or team can clinch, the same graphic with them alone and the trophy filling the right side.
- **Champion graphics** in gold: *Lando Norris, World Champion*, *Four-time world champion*, *First eight-time champion*; the constructors' version shows both drivers.
- **Ratings, permutations, Driver of the Day and Driver of the Season** show the driver standing beside the graphic when they have a full-body picture.
- **Standings, Simple** looks like the standings graphic: the top three as cards (points on red), then team-colour bars with red points and the places moved. **Detailed** is the full table again.
- **On phones**: long names no longer push the Dashboard standings' points off screen, the Recent results table fits, and the Stories filters wrap instead of running off the side.

## 3.19.1

- A perfect rating shows as **10**, not 10.0, in the graphics and on the Fan Voice page, so it fits its box.
- Half points (2021's Belgian Grand Prix) fit their boxes in the standings and results graphics.

## 3.19.0

**3.19.0: every session gets its story.**

- **Practice**: a story for each practice session (*Leclerc fastest in Practice 2*) with the classification as a graphic, like F1's: every driver, their team, the gap to the fastest and, when logged, laps run.
- **Sprint qualifying** gets a story and graphic in the qualifying format (*Norris takes sprint pole in the Netherlands*).
- On sprint weekends, qualifying's story now follows the sprint's, the order they run in.

## 3.18.3

- **Story graphics for the real seasons** (2016 to 2024) too: results, standings, ratings, permutations and the Driver of the Day cards, as in your own seasons.

## 3.18.2

**3.18.2: Driver of the Day, shown in the story.**

- The Driver of the Day and Driver of the Season cards appear under their stories, like the other graphics; click one to save it.
- Driver of the Day headlines say the driver was voted Driver of the Day (*Verstappen voted Driver of the Day*, *Fans vote Verstappen Driver of the Day*), and call it their drive of the season only when it beats every rating they've had that year.

## 3.18.1

**3.18.1: F1 Fan Voice gets its own tab.**

- **Performance → Fan Voice**, next to Teams and Drivers. Drivers now shows only pace measured from your times.
- Fan Voice is drawn like the story graphics (team-colour bars, logo, photo, name and a green score): every driver for the Grand Prix you pick, and the top ten over the last 5 races and the season, side by side. Each list saves as an image; the race's has every driver, so it runs taller than the usual 1080 × 1350.
- The logo uploaded in Settings → Story graphics stands in for the F1 in *F1 Fan Voice*; without one, it says F1.

## 3.18.0

**3.18.0: looks, and permutations for every title.**

- **Looks** (Settings → Look): **Classic** (Pitwall as it has always been), **Broadcast** (F1's TV graphics: near-black, red stripes, bold capitals, angled buttons, the banner as a team-colour slab), **Paddock** (light and editorial: white cards, black and red) and **Livery** (your team's colour is the whole look, with its livery stripes in the second colour). Each takes the team colours from the theme and uses your fonts. In the new looks the standings open with the top three as podium cards, as in the results graphics.
- **Constructors' permutations** get their graphic too: a table by the points both cars score (*If McLaren score 43 points (1-2)*) against the most each rival may score.
- **Sprint weekends**: a title that can be won in the sprint gets its own preview and graphic before the sprint (by sprint finish); after the sprint, the race's permutations come with the sprint's points in, and a title settled in the sprint is told as one ("sealed the title in the Qatar sprint, with the Grand Prix still to come"). They used to fall back to text, as the sprint and race together can only compare points totals.
- **Permutations leave out drivers who can't be champion**: a driver who could finish ahead but can't win the title no longer appears in a contender's table.
- **Season ratings**: the Fan Voice story has a second graphic, the season's average ratings so far. Stories show the old tables only where a graphic can't be made.
- The permutation, Driver of the Day and Driver of the Season cards no longer have the driver's photo faded behind (it can come back later).

## 3.17.1

**3.17.1:** the **Driver of the Day** and **Driver of the Season** cards are in the story-graphics style: portrait 1080 × 1350 with your logo, the driver faded in behind in their team's colour, their name, the rating in its green box (the number of awards in gold for the season), their figures (grid, finish, car pace and qualifying; or average rating, last five and races rated), why they won it, and the runners-up below.

## 3.17.0

**3.17.0: story graphics.** Stories now carry F1-style graphics, drawn as images you can save (click one, then **Save image**; 1080 × 1350, sized for social posts):

- **Driver and team standings** in the race report: the top ten in team colours with logos (and each driver's photo and their move since the last round), the points in red. Once a title is settled, the champion's points are gold from that round on; a title won at the final race is gold only in the final standings.
- **Results** for the race, the sprint and qualifying: the podium (or the front three) with photos, flags and points (lap times and gaps for qualifying), then fourth to tenth with team logos.
- **Driver ratings** in the Fan Voice story: the race's top ten with their ratings, ties marked.
- **Title permutations** in the title previews: one graphic for each driver who can be champion that weekend, with their picture faded behind and a table: *If VERSTAPPEN finishes* P1, P2… against where each rival must finish (*P3 or lower*, *out of the points*, or *anywhere*). At the final round every contender gets one; before that, only those who could clinch it there. A weekend with a sprint, or the constructors' title, can only compare points totals, so those keep the written version, which is also there under each graphic.

The logo slot at the top of each graphic takes an image you upload in **Settings → Story graphics** (F1's logo belongs to Formula 1, so it can't come with Pitwall); until then it shows Pitwall's name. The graphics use your display font.

## 3.16.0

**3.16.0: the strategy learns from your race (the Monza debrief).** At Monza a one-stop would have won and the strategy showed it, then on lap 18, while you led, it switched to two stops and you finished third, and after the first stop it wanted used hards over new mediums. The reasons, and what changed:

- **Each tyre's pace comes from your race laps.** The hard's practice pace came from three low-fuel laps and was 1.9 s a lap too slow; in the race your hards and mediums ran the same pace. Every compound you run in the race is now set by your laps on it, weighted by how many there are, and remembered after you change tyres.
- **Laps in a fight don't count as wear.** Laps 15 and 16, fighting for the lead, were a second slower and read as the hards falling off 0.27 s a lap. A lap spent within a second of the car ahead is now left out of the fall-off (yours and every rival's), and the fall-off is the typical lap-to-lap trend, not a line that a slow lap or two can tip. For pace, those laps are used only when there's nothing cleaner (a cautious figure).
- **No tyre is assumed never to slow down.** With no fall-off measured in practice, the hard had none at all, which is why 24 laps on a used hard looked as good as new mediums. It now takes the next compound's fall-off, scaled by how much slower it wears.
- **A short practice run is weighed against the grid's.** Your 5-lap medium run said 141 ms a lap of fall-off; it now counts with the grid's figure as five laps (about 100; your race mediums lost about 95).
- **Rivals stop as the AI does.** The odds had Verstappen stopping on lap 24 for softs to last 29 laps; he ran his hards to lap 31. Rivals now plan on the grid's tyres and, when they have to stop, go as long as their tyres allow (Leclerc's mediums to lap 22, Verstappen's hards to 31).
- **Passing costs time.** In the odds, a car that gets past now loses time doing it (half a second where passing is easy, a second where it's hard): the price of rejoining behind cars after a stop.

Replayed through Monza, the strategy holds the one-stop (pit on lap 31 for mediums, P1) from lap 12 until your stop, and after it plans the last stint on softs, not old hards. The Netherlands race still comes out as before (the safety-car call on lap 30, 15 changes of plan).

## 3.15.0

**3.15.0: the phone app updates itself.** When Pitwall on the computer has a newer version, the Android app downloads the matching app from it by itself (with progress), then one tap on **Install** puts it in. The first time, Android asks you to allow installs from Pitwall and to confirm; once Pitwall has installed itself, Android 12 and later let it update without asking. This needs the 3.15 app: getting there from an older one is the download link one last time. **Connection status:** the "offline" note on the phone shows for three seconds and then slides up out of the way, once each time the computer goes away (it kept coming back while the computer was off); a thin line along the top of the screen stays all the time, yellow while the computer is away and green when it's connected.

## 3.14.2

**3.14.2: fair pace, fixed.** At Monza the strategy had the hard at 1:24.1, two seconds slower than any lap driven on it. Two things were wrong. **Boost:** each lap is put on the same footing for the ERS energy it deployed, at 1.1 ms a kJ; measured on the 2026 season's practice laps it's 0.35 ms (your own laps; 0.07 across the grid), so a lap with a big deployment was made a second and a half slower than it was. It's 0.35 ms now, against your usual deployment over the whole weekend (each session used to have its own reference, and laps below it weren't corrected at all). **Runs that get quicker:** a run whose laps got faster had its pace taken from the line through them followed back to its first lap, which made it slower than any lap driven; it's the run's average now. Monza on a new set and an empty tank: soft 1:20.08, medium 1:20.51, hard 1:21.84 (it was 1:20.92, 1:20.86 and 1:24.10), and the plan is soft then hard.

**Race pace in Live Race.** The undercut, the overcut and the finishing odds now take every car as it's really lapping, not only as practice said. Each car runs on one model (your own practice for your car; the grid's for the rest, since one AI driver's practice is too noisy, with its figure for each tyre set by how the whole field is lapping on it), plus the car's own offset from its last three clean laps (at Zandvoort early on, everyone was 0.5 to 1.5 s a lap quicker than practice), which carries onto its next set. A rival's set falls off as its own laps show, a rival only stops again when it has to (its set won't reach the flag, or it still has a second compound to run: the AI doesn't stop just because new tyres would be quicker), and every car's own fuel is in its laps. On lap 3 of the Netherlands race the undercut on Verstappen now says you'd come out 0.85 s ahead (it said 0.21 s behind). **The prediction, checked:** replaying the Netherlands race and predicting the finishing order of the whole field at points through it, your predicted place is now right from lap 5 to lap 35 and P2–P3 from lap 45 to 60 (you won; it used to say P4–P9 for most of the race), and the strategy changes its call 16 times instead of 18.

## 3.14.1

**3.14.1: faster updates.** A version just published downloads slowly from GitHub until its servers have a copy (175 KB/s against 12 MB/s once they do), and the first person to update got the slow one. Pitwall now downloads an update in four pieces at once, so even then it's about four times quicker, and checks the whole file is the size GitHub lists before installing it. Publishing a release also fetches the installer once straight away, so GitHub's servers have it before anyone updates.

## 3.14.0

**3.14.0: fuel to carry.** Current Weekend, and Live Race before the start, show how much fuel to put in: your burn a lap from this weekend's practice (and the sprint) times the laps, plus half a lap to spare, for the race and for the sprint when it's still to come (My Team: each of your drivers). Only proper laps count, within 7% of your typical lap, so out-laps, in-laps and slow laps don't pull the average down; checked against your Hungary and Netherlands races, practice gave 1.039 and 0.990 kg a lap where the races burnt 1.036 and 0.986, and you'd have carried about 2 kg less in each. **Fuel at the flag:** during the race a Fuel card projects what will be left when the chequered flag falls (what's in the tank, less the burn times the laps to go), from this race's own burn after three laps and practice before that: a green box with the laps spare, or a flashing red one with how much a lap to save.

## 3.13.2

**3.13.2:** updates come from the Pitwall repository on GitHub ([CattywampusWiddershins/pitwall](https://github.com/CattywampusWiddershins/pitwall)): from this version on, Pitwall checks its releases when it starts.

## 3.13.1

**3.13.1:** Pitwall updates itself without being asked. A new version downloads in the background as soon as Pitwall sees it; then **Restart now** puts it in, or **Later** leaves it to install by itself when you close Pitwall. No installer to click through, and the download's progress is in **Settings → Updates**.

## 3.13.0

**3.13.0: an installer, and updates that install themselves.** Pitwall for Windows is now an installer (`Pitwall-Setup-<version>.exe`) instead of a portable .exe: it installs for your user with no administrator prompt, adds Start menu and desktop shortcuts, and uninstalls from Windows Settings. Your careers and settings were already in your user folder, so they carry straight over (install, then delete the old portable file). A new version on GitHub now shows **Update now**: Pitwall downloads the installer (with progress), closes, installs it quietly and opens again on the new version. Copies that weren't installed get a **Download** button instead.

## 3.12.0

**3.12.0: pictures included, and updates.** Pitwall now comes with photos for 36 real drivers, logos for 15 teams and pictures of 11 cars, so a new install has them from the start. Your own uploads take their place, and removing one that came with Pitwall keeps it removed (a **Default** button brings it back). Your own driver and My Team are still yours to add. **Updates:** Pitwall checks GitHub for a newer release a few seconds after it opens and shows it at the top of the page with the notes and a download; **Settings → Updates** shows your version and checks on demand. See *Publishing an update* above to set it up.

## 3.11.2

**3.11.2:** the green numbers beside drivers' and teams' totals (Drivers, Teams, their pages, Career Stats) can count what was **added in the career** or **added this season**: a toggle on each of those pages, kept as a setting. **Banners:** the car picture on the dashboard, driver and team banners is cropped to the car, so it shows bigger. **Dashboard:** the form results shrink to fit their tile, so nothing is cut off on a narrow window or a phone.

## 3.11.1

**3.11.1:** lapped cars are counted from the lap counts. Laps down came from how far round the lap each car was, measured against the furthest any car had got on the lap, which early in a lap is tiny: at the start half the field flickered in and out of "lapped", and when the gaps bunched behind a safety car cars were shown two laps down. This shows in Race Replay's field and in Live Race (rejoin, odds). **The field** has bigger names and cars (the car pictures cropped to the car), and every tyre is a round icon. **The track map's filter** lists the drivers in running order.

## 3.11.0

**3.11.0: strategy and undercut, checked against the 2026 Netherlands race.** Run through the race second by second, the old strategy changed its call 49 times; it now keeps one plan, moving only the lap of the stop. **Tyre wear limit 75%** (was 70%). **Tyre life** counts only the wear a set has put on in green-flag laps: a used set no longer looks worn out (its wear when fitted was counted as this stint's, so the used softs got 6–8 laps of life and lasted 16), and laps behind the safety car no longer make new tyres look good for 300 laps. The first laps on a set lean on the practice rate. **Fall-off** from the stint's laps leaves out laps behind a safety car or VSC (they made the hards look 5 s a lap slower every lap, so staying out looked hopeless) and waits for five clean laps. **Plans:** when nothing fits on one or two more stops, a third is tried, so stopping under a safety car is always on the table (on lap 30 it was ruled out by a lap, and the call didn't come); a plan in hand isn't dropped because the tyre life moved by a lap, and a new plan has to win at two odds updates running before it's shown, so one lucky run can't call you in. **Undercut:** the cards follow the order on track unless a stop has a car out of place (Hamilton takes over from Verstappen once he's passed him), you're no longer listed among the cars you'd clear, the safety car's cheaper stop is used, one car can't fill both cards, and the cards hold steady in the pit lane and the few seconds after it, until the game has a gap for you again. **Pit loss learned in the race:** every stop is measured (in-lap and out-lap against the car's laps before it) and the race's figure takes over from the first one; stops behind a safety car, and any more than 3 s over the track's figure (a new front wing, a penalty), are left out. When the race ends, its figure is saved for the track, so next season starts from it; you can still change it in the race strategy panel.

## 3.10.4

**3.10.4:** a race recorded while Pitwall was open shows as recorded straight away. The list of recordings was read once per run, so a race finished after Race Replay or a story link had been opened was listed as rebuilt lap by lap until Pitwall was restarted; it's now read again a few seconds after each race ends.

## 3.10.3

**3.10.3:** on the track map, cars in a race rebuilt lap by lap no longer jump back to the line a while after crossing it. Those races measure each lap as 5000 m, so on a track with your own (shorter) outline the cars ran on past the line and snapped back when the next lap began; the lap is now stretched to the outline.

## 3.10.2

**3.10.2:** smoother replays. The recording has a sample a second; the replay now draws every frame, sliding each car between the samples either side of the moment shown, on the gap view (the gaps count along too) and on the track map (over the line as well), at any speed. A window left in the background doesn't skip ahead when you come back.

## 3.10.1

**3.10.1:** a story about contact or a battle opens its replay with only those two drivers on the track map, from the lap it happened. Everyone (or a tap on any driver) brings the rest back.

## 3.10.0

**3.10.0:** a track map in Race Replay. Every car is drawn where it is round the lap, in its team colour, with your car outlined and on top. The outline is your own car's path from a weekend session at that track (kept from the first session logged there with telemetry, and replaced by later ones), so the cars sit exactly where they were; at a track you haven't driven yet it's the circuit drawing, with the cars placed by how far round the lap they are. Under the map you choose who's shown: everyone to start with, a tap on a driver hides them (greyed out) and another tap brings them back, and two presets, Top 10 and Around me (you and the two cars either side; the four behind when you lead, the four ahead when you're last), follow the order as it changes.

## 3.9.6

**3.9.6:** the live strategy stops flipping every lap when the tyres only just last. The wear rate was the wear over the tyre age, and the age only goes up at the line while the wear climbs all through the lap, so the tyres looked a little worse every second until the line: a no-stop plan that just fits was ruled out mid-lap (over the 70% limit) and came back at the line. The rate now counts the part of the lap driven, and a tyre age the game reports a moment late is put right when the car crosses the line. Checked against the 2026 Netherlands sprint recording: one call (no stop) for all 24 laps, where it used to change about 50 times.

## 3.9.5

**3.9.5:** a fuller dashboard. The tiles fill two rows: average finish and average qualifying (with your best of each), positions gained from the grid, DNFs and your form over the last five races join the rest, and Fastest laps takes the Predicted finish slot once there is no forecast to show. The banner drops the driver type and shows your team's car picture, if you have added one.

## 3.9.4

**3.9.4:** fonts reach the phone too. Uploaded fonts already travelled with your data; an installed font now carries a copy of its file (made when you pick it, or with Copy for your phone in Settings for one picked earlier), so a paired phone or tablet shows it even though it isn't installed there. The PC still uses the installed font.

## 3.9.3

**3.9.3:** the Android app works again: its build now packs the app/ folder of the interface (it only took the top-level files, so the app had none of its code after the 3.9 split).

## 3.9.2

**3.9.2:** Race Replay's field view no longer piles cars up at the bottom: the lead lap is scaled to leave room, lapped and retired cars get a row each under a Lapped / Out line, and the view grows taller when it needs to.

## 3.9.1

**3.9.1: lap-by-lap replays of older races.** Races logged from F1 25 before recordings began (3.7) appear in Race Replay marked Lap by lap, rebuilt on the spot from every car's lap times, stints, wear and safety-car laps: the order and the gaps are exact each time the cars cross the line and smooth in between. They have no live dashboard, aren't stored anywhere, and their stories link to them too. Recorded races are unaffected and always take priority. Lapped cars are now told apart by how far round each car is, not only by the order of the gaps, so they show as laps down (in Live Race too).

## 3.9

**3.9: under the hood, backups and replay links.** The app's code is split into one file per area under src/app (loaded in order; every page renders exactly as before), which makes changes quicker and safer. **Live Race** now updates only the cards that changed each second instead of redrawing the whole app: the menu, your scroll and open sections stay put, and the ERS plan is worked out once a lap. **Backups:** besides the daily one (kept 14 days), Pitwall backs up after every race logged from F1 25 and before an import, a new season or a restore (the last 20 of those); Settings lists them with Back up now, Open the folder and Restore (which backs up what you have first). **Replay housekeeping:** Race Replay can keep recordings for every season or only the last 1, 2, 3 or 5 (older ones are deleted), delete a whole season's recordings, and clear recordings that belong to no career. **Replay links:** race, sprint, contact, battle, penalty and Driver of the Day stories link to the recording; contact and battles start from the lap it happened.

## 3.7

**3.7: race replay and a steadier strategy.** **Race Replay** (its own page): every race you drive with telemetry on is recorded from the live feed, a sample a second, and kept gzipped in the data folder under replays (about half a megabyte a race, so a whole career fits). Pick a race to play it back at 1x to 20x, with a timeline to jump around: the field drawn by its gaps to the leader (cars slide as the gaps change, lapped and retired cars at the bottom), the Live Race dashboard as it was at that moment (strategy, undercut cards, rejoin; no sounds), and the position chart growing lap by lap. Only races logged in the career are listed; races from before 3.7, races without telemetry and historic seasons can't be replayed. **Strategy:** the odds are worked out again every five seconds, not once a lap, and the plan in hand is kept unless another is clearly better (10 points likelier to finish ahead than behind), so the call doesn't flip. A pass is likelier the more pace the car behind has (the track's chance is for half a second a lap), and a car that fails has another go three laps later. Each rival's next stop is varied by up to two laps either way. **Safety car:** stopping now is judged through the same odds: nobody passes behind the safety car, rivals due to stop soon take the cheap stop, and the field bunches up for the restart (within a second of each other nine times in ten), so a green-flag stop afterwards costs a lot of places. The Undercut card names every car further up that the stop would also clear. **Learned overtaking:** every fight in a live race (a car within a second of the one ahead) is counted, and once a track has enough of them the slider suggests a difficulty from your own races.

## 3.6

**3.6: overtaking odds.** Every track has an **overtaking difficulty** (a slider beside the pit loss in the race strategy panel; Hungary starts at 90%, so a driver who catches the car ahead gets by one time in ten). Live Race runs the rest of the race 300 times with every car on its own plan: a car that pits is placed by its time, while one that catches the car ahead on track gets one go at passing (a failed pass leaves it stuck until one of them stops). Each plan gets its odds of every finishing position, and a plan replaces the quickest one only when it is likelier to finish ahead of it than behind; when the two are even, the one with the better best case wins. Where passing is hard, this favours track position and the undercut, and the Undercut card says so. **Rejoin fix:** lapped cars no longer count as ahead of you in the rejoin position. **Capitals:** drivers’ surnames, countries and race names show in capitals throughout.

## 3.5

**3.5: undercut and overcut.** Live Race now remembers who you were fighting: whenever you, or the car ahead or behind, goes into the pit lane, the running order from 10 seconds before counts (a car can be passed on the way in). Before anyone stops, the **Undercut** card (on the car ahead) and the **Overcut** card (the car behind’s undercut on you) predict where you’d come out if one of you stopped this lap and the other the next: the gap now, less what the new tyres buy over the old ones (each driver’s own race pace per tyre, fuel-corrected, the cold out-lap counted). Once one of you has stopped they go live: where you’d be if the other stopped right now. The graphic keeps the car at risk in the middle with the other car within a second either side (the real gap is always written underneath), the space between them green when the gap moves your way and red when it doesn’t, lap on lap. Every rival’s stops left are predicted from their own pace; a car that won’t stop again gets the battle forecast instead (behind: the car really behind you; ahead: the remembered car, until five laps running say you won’t catch it). After a stop the battle pace counts from the first normal lap (one lap, then two, then three). The live strategy also judges plans by where they’d finish, using every rival’s own plan and half a second for each car you’d have to pass, so a plan that finishes higher beats one that’s only quicker. **Installed fonts:** each font slot in Settings can also use a font installed on your PC.

## 3.4

**3.4: fair pace.** Pitwall now logs every car’s fuel and ERS deployment each lap, and puts every lap used for pace on the same footing before the strategy and forecasts use it: as if the tank were empty (0.035 s a kg, from the fuel the game reports) and as if the driver had used no more energy than on their most frugal laps of the session (about 1.1 ms a kJ over that). Without this a car getting lighter hides its tyres’ fall-off, and a low-fuel run looks faster than it is. A run on a set that was already worn now counts as the new set it was: its wear says how many laps old it really was, so the pace and life it gives are a new set’s. In the race, the fall-off Live Race measures on your stint is fuel-corrected too. Sessions logged before 3.4 have no fuel data and are used as they are.

## 3.3

**3.3.** **Fonts:** upload your own in Settings (a display face, its bold, and a body face; TTF, OTF or WOFF), such as F1’s, which belong to Formula 1 and can’t come with the app. **Car pictures:** upload one per team on the team’s page; it shows in the team and driver banners (and will feed the undercut graphic). **ERS:** in qualifying a straight that crosses the start line is split there, since only this lap counts and nothing gained after the line helps it; in both plans each straight uses its own correction from your laps where you drove it with and without boost (the lap’s average elsewhere), so a straight where boost really pays gets more of it.

## 3.2

**3.2.** The career tile shows the number you race (the 1 when you run it). The dashboard shows where the title forecast has you finishing. Standings has a simple view (points only) next to the detailed one, and the Title Forecast is now a tab there. Tyre allocation keeps its session layout all weekend (practice is one column): on a normal weekend the practice and Q3 sets go back, on a sprint weekend everything but the race, Q1 and Q2 sets; the game’s tyre data now only supplies wear (its “available” flag means usable in the session running, not returned). Stories: a wheel-to-wheel rivalry takes three races running with a battle, rivalries born at one race share a story, the race report names only the most serious contact and ends with the top ten of both championships and their moves, and a contact story with several incidents is told once. Transfers shows this season’s moves, and the driver pool’s sections fold away. Career stats name drivers who are off the grid. Circuits show your own results only. The debrief charts the championship around you over the last three races. The battle forecast never blanks: green while the gap shrinks, yellow while it grows, NOW inside a second; it compares only laps both drivers have completed, without in- or out-laps.

## 3.1.1

**No more predicted transfers (3.1.1).** Past the real-history years, a new season starts with exactly what the Next Season tab shows: this season’s grid with only the transfers you confirmed, and the calendar you laid out there. The AI transfer market and the F2 rookies it brought in are gone; empty seats stay empty until you fill them. Seasons that follow real history still start on the real grid, with your moves on top, and the tab shows that grid too.

## 3.1

**Debrief (3.1).** After a race (or sprint), the Live Race tab is a full debrief until the next session: the result and what it did to the championship; for each of your drivers the places made from the grid, how far off the best race on their own pace (or how far under it), race-pace rank, passes made and lost (and on lap 1), best lap and the lap their best sectors add up to, the gap to the teammate, the strategy against the quickest one in hindsight, and every stint’s pace, fall-off and wear; then the positions lap by lap with your cars highlighted, lap times against the winner and the cars either side of you, race pace by driver and by team, who stopped when around you, the fastest sectors of the race, and the whole field’s strategies and penalties. My Team careers get both drivers side by side.

**Sounds fixed (3.1).** The Live Race sounds now play: the app’s security settings blocked uploaded sounds. If a file still can’t play, a message says so.

**Lapped cars (3.1).** A car a lap or more down is shown laps down again (+1 lap): the game’s gap to the leader for a lapped car isn’t a real gap. Races already logged are put right when the app opens.

## 3.0

**Next Season (3.0).** The Season page has a **Next season** tab: next year’s line-up as it stands (this grid with only the moves you’ve confirmed for next season; nothing is predicted), with transfers made from here taking effect next season only; and next year’s calendar, which you can reorder, cut, add to (any circuit F1 has raced, or that F1 25 has) and mark sprints on. That calendar is the one the season starts with. **Announce** puts it in the stories round by round, with each venue’s last winner and most wins in your career, and a breaking story for any venue new to the calendar (when F1 last raced there, or that it’s new). Each track has a contract (roughly the real ones to start with), shown as the seasons left after this one; change it and the press reports the new deal, the extension or the shorter one.

**Tyre allocation, reworked (3.0).** A weekend has a fixed number of dry sets for its format (8 soft, 3 medium, 2 hard on a normal weekend; 6, 4 and 2 on a sprint weekend; change them under Edit presets, for every preset of that format), and each preset decides which session every set goes to, laid out like the game’s Tyre Allocation screen. Set it once and every weekend with that preset follows it. The sets in practice go back at the end of the last practice session; tap any set to mark it returned, or to bring it back, when the game did something else.

**Story fixes (3.0).** One contact story a weekend: heavy contact first (a penalty, or a car out within a lap of it), then contact between title rivals, then any other; several heavy ones (or several between rivals) share the story, and from the rest one is picked. The defending champion line names the champion and only runs when they win. A wheel-to-wheel rivalry dies down quietly, with no story.

## 2.5

**Live Race (2.5).** Current Weekend has a second tab, **Live Race**: a race dashboard fed by F1 25 every second while you drive the race or the sprint. When a race starts it opens by itself (once), a red light shows on Current Weekend while it tracks, and Current Weekend opens straight on it. It shows your position, the gaps ahead and behind, your tyre (compound, age, wear) and: **a live strategy** that follows the plan you picked (or builds one from the tyre you start on), measures how the tyre is really going (fall-off from the stint’s laps, life from its wear), moves the stop to suit, switches plan when another is now 2 s or more quicker, and only uses the sets you have left; **PIT THIS LAP** when it’s time, flashing, with your own sounds (the pit sound, then the tyre’s), played once: again only if the tyre changes or the stop moves on by more than a lap; **PIT NOW** under a safety car or VSC when stopping at the cheaper loss is quicker, and, when that stop would be an extra one in your last stint, only if your pace on new tyres can win the places back (1 s a car plus 0.5 s an overtake, over the laps left); **tyre offset**: leading with time to spare, it extends the stint until the car behind is about a pit stop plus 1.6 s back; **where you’d rejoin** if you stopped now, and the gaps; **battle forecasts** (striking distance in so many laps, from the last three laps’ pace; grey within a second) or, while a stop is still to come, **the undercut** (the zone, the gap, the threat, from the last three sectors, in- and out-lap sectors left out); **the championship as it stands**, with the full tables a click away and, where the title can be decided, who would be champion if it finished like this; **the weather** now and in steps of minutes, animated; and **the ERS map**, learning from the race as it goes (the ERS panel on the Weekend tab stays on practice and the sprint). My Team careers follow your car, your teammate, or both side by side. Before the race, pick the strategy to follow on the Live Race tab; after it, the tab is a **debrief** (your strategy, the quickest one in hindsight from your race pace, how far off the best race you were, how much of your energy you deployed) until the next weekend’s first session, with a **celebration** when a title was decided (a big one if it’s yours). Sounds go in **Settings → Live Race sounds**.

## 2.4

**Strategy forecast (2.4).** The strategy now only learns from sessions that agree on tyre wear: if one of your compounds wore more than 1.5 points a lap differently in an earlier session (say FP1 ran on a different tyre-wear setting), that session and everything before it are left out, for you and the grid, and the panel says so. A harder tyre measured as dropping off or wearing faster than a softer one keeps its pace, but its fall-off or wear is rebuilt from the other two compounds (each changed figure says why). With two or more of your own compounds measured, a missing one is worked out from your own runs rather than the grid’s. Pit stops cost what they cost at that track, with figures for green flag, virtual safety car and safety car (typical values per track; set your own under the strategy). **Tyre allocation:** pick the preset you chose in F1 25 (Softer, Balanced, Harder) next to the race distance; like the distance, it carries over from the previous round. The Current Weekend tab shows the allocation laid out like the game’s screen: each session’s sets, the ones returned, and what’s left, with each set’s wear. Where a session sends F1 25’s own tyre-set data, that is used (every set’s wear, and whether it’s still yours); otherwise the preset stands in, each stint using a fresh set and the two most-used going back after each practice session. Your plans only use sets you still have, and a used set starts its stint already worn.

## 2.3

**Fixes (2.3).** Safety cars and virtual safety cars are counted as they come out (the game’s own count at the end could stay at zero), with the laps each one ran. Contact is linked to what it caused: damage registered within a second of the contact, and a retirement within a lap of a car’s last contact; a retirement no longer gets blamed on any contact earlier in the race, and the race report and incident stories say when a car was damaged or put out. A penalty the game reported but that didn’t stand (undone with a flashback, say) can be removed with the × next to it in the race’s Strategy & penalties table. A pass now counts once it has held for 2 seconds. Stories: title rivals who move together share one story (“a title battle seems to be developing between…”, “Norris and Leclerc slip back”), a chaser dropping back is said to fall beyond a race win (or two, or three) behind, and only one who is out of contention “can no longer catch” the leader; a change of leader no longer reads as the end of a fight. Battles and wheel-to-wheel rivalries are told without counting passes, except how many times the lead changed hands, and a fight for the lead that didn’t end in the win says it may have cost them. A transfer that contradicts a rumour marks it denied (one that fits confirms it; undo the transfer and it reopens), and a rumoured move before a contract ends says so. The dashboard shows only the wheel-to-wheel and bad-blood rivalries you (or your team) are part of.

## 2.2.2

**Race boost can run the battery out (2.2.2).** The race plan now uses the same lap-time search as qualifying: boost may empty the battery before the end of a straight where that is still the faster lap, such as when a big recharge zone follows and refills it for the next straight. Over a lap it still harvests what it spends, so the battery lasts the stint. Harvest is measured per unit of braking where the battery had room, since a full battery turns harvest away and practice laps run full would under-count it. The per-lap deploy limit never sits below what you actually deployed in a lap.

## 2.2

**ERS in the race (2.2).** Pitwall now follows your car through the whole weekend, the race included. While you race, the ERS panel on the Current Weekend tab goes live: your battery, deploy mode and energy deployed update every second, and each new lap the plan is rebuilt. Your racing laps join the measurements (not the start, pit laps, or laps more than 3% off your typical pace, such as behind the safety car), and once there are a few, harvest comes from them. The plan also adapts to the battery: it takes the charge you crossed the line with, keeps 5% for the flag, and spreads the rest over the laps left on top of what you harvest. A full battery late on goes on boost instead of being wasted; a low one means boost only from what you harvest. A chart shows the battery at the line lap by lap against that path. The finished race is saved with its profile, so it counts too.

**Qualifying deployment (2.2).** A second panel plans the flying lap. Every lap in practice or qualifying that is mostly hotlap or boost on full throttle counts (qualifying’s parts add up), and out-laps and in-laps drop out on their own. Hotlap is the base and boost goes on top: the energy is what the battery starts the lap with plus what the lap harvests, up to the per-lap deploy limit. Charge left at the line is wasted (the in-lap recharges it), so the plan aims to cross the line empty (2.2.1): boost grows wherever it still gains time, until the battery, or the per-lap deploy limit, runs out. Running the battery dry before the end of a straight costs the deployment that can’t happen, carried down the rest of the straight, so the plan only lets it happen where that is still the faster lap, such as a straight followed by a big recharge zone; those zones are marked “runs out” (or “limit”, where the deploy limit ends it). Anything left at the line is explained: usually what the last corners harvest after the final straight, too late to use. As in the race plan, deployment is measured per speed band, zones are stretches of a straight, and the time gained is checked against your own laps with and without boost.

## 2.0

**ERS: where to boost (2.0).** In practice and the sprint (and, from 2.2, the race and qualifying) Pitwall follows your car alone (never the AI) in 20 m slices of the lap: throttle, brake, speed, the battery, the deploy mode, energy deployed and harvested, MGU-K power and where the car is. From your long runs (the laps the strategy uses, the sprint included) it measures what boost really drains against normal deployment, what you harvest a lap and how full the battery is. Only normal and boost count; laps in no deployment or hotlap are left out, and so are laps on intermediates or wets. The plan spends what you harvest a lap, less what normal deployment already uses, so the battery lasts the stint, and puts boost on the straights where it buys the most time per joule. Each zone is a stretch of a straight, usually from the corner exit, since the speed it gains carries all the way down the straight (so long straights come first); the battery has to keep enough charge to reach the end of every straight, and a boost that would leave it dry is cut short. Deployment is measured per 20 km/h speed band in each mode (shown in the panel), since the game deploys differently as speed builds (in 2026, normal deployment fades at high speed while boost holds on); the planner uses those curves, and counts extra power out of slow corners for less, where the tyres can’t put it all down. The time gained comes from a model (extra power accelerates the car, drag takes some back), scaled by your own laps where you drove the same straight with and without boost (leaving out straights within a second of the car ahead, where the slipstream flatters the speed, and before 2026 straights with DRS open; from 2026 the straight-mode wing is open on every straight for everyone, so it doesn't count). The Current Weekend tab draws your own track outline with the boost zones, braking and full throttle, or where you actually used boost (“Your laps”), plus the battery over a lap and the measured numbers. If the map comes out mirrored, **Flip map** fixes it for that track. The detailed profile is kept for the current weekend only; the track outline is kept for good.
