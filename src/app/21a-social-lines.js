/*
  What people say on the social platform, by what they're reacting to. {d} a driver (surname), {t} a team, {gp} the Grand
  Prix, {o} the other driver it's about, {q} a short quote. A line whose names aren't known is never used, and nothing here
  states something Pitwall can't know (a lock-up, a lucky safety car). People are mostly kind: the sharp words are for
  contact and rivalries, where both sides' fans turn up.
*/
const SF_LINES = {
  winFor: ['{d} is on another level right now', 'That was a masterclass from {d}', 'Champion’s drive from {d}', 'I said it in pre-season, {d} is the real deal', 'I actually teared up. Well done {d}', 'Calm, clinical, {d}', 'Anyone still doubting {d} after that?', 'Textbook race management', '{d} made that look easy, and it wasn’t', 'Mega drive. Proper mega.', 'The pit wall got it right as well, credit to {t}', 'What a time to be a {d} fan', 'Respect to {d}, that was a very complete weekend', 'Well deserved, {d}', 'Happy for {d} and everyone at {t}', '{t} gave {d} a great car and {d} did the rest', 'I was nervous until the very last lap', 'Going to watch that one again tonight', 'Big smile on my face after that. Thank you {d}', 'My kids were jumping on the sofa at the flag', 'Not even a {d} fan, but that was brilliant', 'Great win for {t}, the whole garage earned it'],
  winHome: ['Winning your home race. It does not get better than that, {d}', 'A home win! The whole country is celebrating', 'That crowd when {d} crossed the line. Goosebumps', 'I was there today. I will tell my grandchildren about it', 'In front of the home fans! What a moment for {d}', 'Imagine winning at home. {d} actually did it', 'The anthem on the podium got me', 'Home hero. Thank you {d}', 'No voice left after today. What a home win', 'This one will mean more to {d} than any other'],
  winOther: ['Gutted for {o}, so close today', '{o} will be back next time', 'Well done {d}, but what a race from {o} too', 'Fair result. {d} was the quickest today', '{o} gave it everything, proud of that second place', 'Congratulations {d}. See you at the next one, says this {o} fan', 'Can’t wait for the next round between {d} and {o}'],
  battleLive: ['{d} and {o} are going at it!', 'Side by side, I can’t sit down', 'Nobody talk to me, {d} and {o} are fighting', 'Neither of them is giving an inch', 'This is going to go on for laps', 'Come on {d}!', 'Come on {o}, stay with it!', 'My heart rate right now', 'This is why we watch', 'Please keep it clean, you two', 'Give us ten more laps of this'],
  contactLive: ['Contact! {d} and {o} have touched!', 'Oh no, {d} and {o} are together', 'Did {d} just hit {o}?', 'Show us the replay!', 'Is there any damage?', 'Are they both still going?', 'That looked like contact between {d} and {o}', '{o} will not be happy on the radio', 'Stewards will have a look at that one', 'I need to see the onboard', 'Keep going {o}, it might be fine', 'Please let there be no damage on {d}’s car'],
  battle: ['What a fight between {d} and {o}', 'Wheel to wheel, this is why we watch', '{d} and {o} going at it, brilliant', 'Neither of them giving an inch', 'Hard but fair, more of this please', 'My heart rate right now', 'Great racing from both of them', 'Respect to both, that was clean'],
  pass: ['WHAT A MOVE from {d}!', '{d} has done it!', 'I am screaming at my TV right now', '{d} is through! What a time to do it', 'That could be the race, {d}', 'Late, brave and perfectly judged', 'Did that really just happen?', '{d} waited for the perfect moment', 'Heartbreak for {o}', 'Hold on now {d}, bring it home', 'Get in there {d}!'],
  passLost: ['Heartbreak for {d}, so close', 'Oh no, {d}. Not this late', '{d} did everything right until then', 'Come on {d}, get it back!', 'I can’t watch. Poor {d}', 'There is still time, {d}. Go again'],
  pole: ['That lap from {d} was unreal', '{d} on pole! What a session', 'Can {d} convert it? I think so', 'That lap deserves to be framed', 'Every corner, right on the limit', 'The onboard of that lap is a thing of beauty', 'Clean air tomorrow, perfect for {d}', 'Front of the grid, right where {d} belongs', 'Great work from {t}, the car looked planted', 'Can’t wait to see {d} lead them into turn one', 'Job half done. Finish it tomorrow, {d}'],
  quali: ['The field is so tight this year', 'Tomorrow is going to be lively', 'What a session, I was on the edge of my seat', 'Great grid for tomorrow', 'Come on {o}, big recovery drive tomorrow', '{o} starting that far back is a shame', '{o} will be on a charge tomorrow', 'Every place counts here', 'The start tomorrow is going to be everything', 'Race pace might shuffle this completely'],
  practice: ['It’s only practice, but good signs', 'Fuel loads, people. Fuel loads.', '{d} quickest in practice, let’s see it in qualifying', 'The long run pace matters more than this', 'Looking good for {t}', 'Nobody is showing their hand yet', 'Lots of setup work going on, I wouldn’t read into the order', 'Promising for {t} if it carries over', 'So good to have cars on track again', '{d} looks comfortable already'],
  dnf: ['That hurts. Poor {d}', 'Chin up {d}, there will be better days', 'Feeling for {d} today', '{d} deserved better than that', 'Brutal for {d}', 'Gutted for everyone in that garage', 'That is hard to watch', 'Heads up {d}, there is still a long way to go', 'Still proud of you {d}', 'Next one, {d}. We go again'],
  contactBlameA: ['That one is on {d} for me', '{d} was too optimistic there', '{d} was never getting that corner', 'What was {d} thinking going for that gap?', 'Not {d}’s finest moment', '{d} owes {o} an apology', 'Feel for {o}, that was avoidable', '{d} has to leave more room than that', 'That could have been a great fight. Shame, {d}'],
  contactBlameB: ['{o} left no space, some of it is on {o}', '{o} turned in as if nobody was there', 'Both of them could have avoided it', '{o} knew {d} was there', 'I don’t think that’s all on {d}'],
  contactEven: ['Racing incident, nothing more', 'That is just hard racing, let them race', 'I have watched it twenty times and it is 50/50', 'These things happen when nobody gives up', 'Nobody really to blame there', 'Glad they are both okay', 'Two drivers going for the same bit of track. It happens', 'They will talk about it and move on'],
  attack: ['{d}, you ruined {o}’s race', 'Not happy with {d} today', 'Give {o} some room next time', 'You owe {o} an apology, {d}', '{o} deserved so much better than that', 'Every {o} fan will remember this', 'You owe {o} points, {d}', 'That was not on, {d}', '{d} fans defending this need to watch it again', 'That should have cost {d} more', 'Hard to like {d} after that'],
  defend: ['Leave {d} alone, that’s racing', '{d} did nothing wrong there', 'Watch it again. {d} had every right to be there', 'Some of you only show up when {d} touches someone', 'I’m with {d} on this one', 'If it was {o} doing that you’d all be clapping', 'Ignore them {d}, we’ve got your back', 'Hard racing. {d} is allowed to fight too', 'Funny how it’s always {d}’s fault with you lot', 'Head up {d}, proper fans know what happened'],
  defendSorry: ['It wasn’t on purpose. Move on, people', 'Everyone makes mistakes. {d} will come back stronger', 'Not {d}’s best moment, but I’m still behind you', 'One mistake doesn’t undo a season', 'The stewards dealt with it. Leave {d} alone now'],
  rivalFan: ['{o} will do the talking on track', 'Big words from {d}. Let’s see Sunday.', 'Posting is easy, beating {o} is harder', 'This will age badly', '{o} does not even need to reply', 'Screenshotting this for when {o} wins', 'Somebody is rattled', 'Cute. {o} is coming for you.', 'My money is still on {o}'],
  rivalMine: ['Tell them, {d}!', '{d} over {o} any day', 'Beat {o} on Sunday and let that be the answer', 'Behind you all the way, {d}', '{o}’s fans are getting nervous', 'This is the {d} I signed up for', 'The {o} fans in here are loud today, I wonder why', 'Go and finish ahead of {o} again'],
  rivalry: ['This rivalry is the best thing about the season', 'I want these two side by side every race', 'Get the popcorn ready', '{d} against {o} is the fight we need', 'Neither of them will back down, this is great', 'Old school rivalry, I love it', 'They bring out the best in each other'],
  rumour: ['If this is true I will lose my mind', 'Where is the source on this?', 'No way this happens', 'It makes too much sense not to be true', 'I would actually love this', 'Please let this be fake', 'Called it months ago', 'Wait for the official announcement, people', 'Silly season starting early', 'Somebody in the paddock is leaking like a sieve'],
  rumourDone: ['Official at last!', 'Can’t wait to see how it works out', 'Good for {d}, well earned', 'Called it months ago', 'Next season is going to be good'],
  rumourNo: ['Knew that was never happening', 'So much for that rumour', 'Good, I like things the way they are', 'And the silly season goes on', 'Never believed that one'],
  dotd: ['Deserved, that drive was special', 'The fans have spoken', 'Fully earned', 'I voted for {d} and I stand by it', 'Hard to argue with that one', 'Got my vote too', 'Great to see {d} get some love', 'Well done {d}, you earned every vote'],
  dotdClimb: ['All those places made up, easy choice', 'Coming through the field like that deserves it', 'That recovery drive was ridiculous', 'Who else would you pick after that climb?'],
  record: ['One of the all-time greats', '{d} is rewriting the history books', 'The numbers speak for themselves', 'Remember where you were for this one', 'Unreal achievement', 'Took years to get here, well deserved', 'Put that in the museum', 'Records like that don’t come along often'],
  preview: ['My prediction: {d} wins', 'Counting the hours', 'Cannot wait for this one', 'I have a good feeling about {d} this weekend', 'Strategy will decide this one', 'One of my favourite tracks on the calendar', 'Watch out for the first lap', 'Flags are up at my house already'],
  general: ['What a weekend', 'This season is something special', 'Loving this season', 'Best sport in the world', 'Already counting down to the next one', 'Great to follow this with all of you', 'Who else stayed up for this?'],
  support: ['Behind you all the way, {d}', 'Good luck {d}', 'Always worth listening to {d}', 'Still my favourite driver out there, {d}'],
  // replies to other fans' posts, and to drivers' and teams': each kind only under a post about the same thing
  reWin: ['Couldn’t agree more. {d} earned every bit of that', 'Same here, I’m still smiling', 'And people said {d} couldn’t do it', 'Enjoy it, days like this are why we watch', 'Not even a {d} fan, but that was a great drive', 'Let’s hope {d} does it again next time', 'Can’t argue with that. {d} was the best out there', '{d} fans everywhere tonight', 'What a day to support {d}'],
  reHome: ['A home win, I would have cried too', 'Imagine the noise in the grandstands for {d}', 'Every driver dreams of that, and {d} did it', 'So happy for all of you who were there', 'Winning at home beats everything. Well done {d}', 'You will never forget that one'],
  reDnf: ['Hard one to take. {d} will be back', 'Feeling it too. Next race can’t come soon enough for {d}', 'One bad Sunday, {d} has plenty of good ones left', 'We’ve all been there as {d} fans', 'It happens to the best of them. Head up {d}', 'Hug for all the {d} fans tonight', 'Was hoping for so much more for {d} today'],
  reBlame: ['Agreed, that was on {d}', 'Harsh on {d} if you ask me', 'I saw it as 50/50 between {d} and {o}', '{d} fan here, and even I can’t defend that one', 'You’d say the same if it was the other way round?', 'Was looking for someone to say this. Poor {o}', 'Come on, {o} could have left more room too', 'Easy to say from the sofa. {d} went for it, that’s racing', 'Both of them will want that one back'],
  reEven: ['Exactly. Let them race', 'Finally someone sensible about {d} and {o}', 'Nah, for me {d} could have done more to avoid it', 'I’d still like to hear what {o} says about it', 'Agree, neither of them did anything crazy', 'This. No need to blame {d} or {o}', 'Hard but fair from {d} and {o}'],
  reContact: ['Is there any damage?', 'Show us the replay!', 'Are they both still going?', 'Whose fault was that one?', 'Oh no, not {o}', 'Please be okay, {d}', 'The stewards will want to look at that', 'I missed it, what happened between {d} and {o}?', '{o} won’t be happy about that', 'I knew those two would meet sooner or later', 'Hope neither of them has to stop for repairs'],
  reBattle: ['I can’t look away from {d} and {o}', 'Come on {d}!', 'Come on {o}, stay with it!', 'Please keep it clean, you two', 'Give us ten more laps of this', 'Neither of them is giving an inch', 'My money is on {d} here', 'My money is on {o} here', 'This is why we watch', 'Best fight of the race so far'],
  rePass: ['WHAT A MOVE', 'Did you see where {d} went for it?', '{o} had no answer to that', 'Hold on {d}, hold on!', 'I woke up the whole street', 'There’s no way {o} lets that go without a fight', 'Brave from {d}'],
  rePassLost: ['Still time for {d} to get it back', 'I feel for {d}, so close', 'Nothing more {d} could have done', '{o} just had more at the end', 'Don’t give up on {d} yet'],
  reGeneral: ['Same here', 'Couldn’t have said it better', 'It really is', 'Best season in years for me', 'Great, isn’t it?', 'See you all at the next one'],
  reStandings: ['{d} looks hard to stop right now', 'Don’t write {o} off yet', 'I’ve got {d} for the title', 'I’ve got {o} for the title', 'One bad weekend and it all changes', 'I can’t stop looking at the points table', 'If {d} keeps this up it’s over', 'Every point counts now'],
  reStandingsDone: ['{d} deserves it, best driver this year', 'Next year it starts all over again', 'Champion with races to spare, says it all about {d}', 'I’d still like to see {o} finish the year strong', 'No arguments from me. {d} was the best'],
  retireLive: ['Oh no, not {d}', 'Gutted for {d}', 'What happened?', 'Any word on what went wrong?', 'That’s such a shame for {d}', 'Nooo, {d}!', 'There goes my prediction', 'Hope {d} is okay', 'Cruel sport sometimes', 'Come back stronger next time {d}'],
  retireTeam: ['Head up {t}, you’ll fix it', 'Give {d} a hug from all of us', 'Feel for everyone in the {t} garage', 'Sorry {d}, you deserved to finish that one', 'Hope you find out what it was', 'Next time, {t}', 'That hurts. Come on {t}, on to the next one'],
  teamPodium: ['Great result {t}!', 'On the podium! Well done {d}', 'Big points for {t}', '{d} delivered again', 'The car looked strong today, {t}', 'So happy for {d} and the whole team', 'Next step: the top one'],
  teamPoints: ['Good points, {t}', 'Solid work from {d}', 'Every point counts, well done {t}', 'That’s a proper team result', '{d} got everything out of that car', 'Keep building, {t}', 'Points are points!', 'Good day at the office for {d}'],
  teamNone: ['Not our day, we go again {t}', 'Still behind you {t}', 'The points will come', '{d} did what was possible today', 'Keep working, it will turn around', 'Next one, {t}', 'We need more pace, but I’m not giving up on this team'],
  teamOut: ['Tough day. Heads up {t}', 'Feel for the mechanics', 'Days like this make the good ones better', 'It can only get better from here, {t}', 'Still proud to support {t}', 'Forget this one and on to the next'],
  titleDriver: ['World champion {d}! I can’t believe it', 'You did it {d}!', 'Thank you for this season, {d}', 'Enjoy every second, champ', 'I’ve followed you since the start {d}. What a moment', 'Nobody deserves it more than you {d}', 'Crying. Actually crying. Congratulations {d}', 'Soak it in, champion of the world', 'Party at {d}’s place tonight?'],
  titleMates: ['Champions! {d} played such a big part in this', 'Thank you {d}, what a year for {t}', 'Constructors’ champions, and {d} drove brilliantly for it', 'Two great drivers, one great team', 'Celebrate tonight {d}, you earned it'],
  standings: ['Still all to play for', 'Consistency wins championships', 'Long way to go yet', '{d} in front, but I’m not writing {o} off', 'Never count out {o}', 'That graph says everything', 'Every point counts now'],
  standingsClose: ['This is so close, I love it', 'One bad weekend and it all changes', 'This is going to the last race, mark my words', 'Next to nothing between {d} and {o}', 'What a title fight we’ve got'],
  standingsBig: ['{d} has one hand on it', 'That gap is getting big. Credit to {d}', '{o} needs a win, and soon', 'Hard to see anyone catching {d} now'],
  standingsDone: ['Champion already! {d} earned it', 'Title settled, now everyone can just race', 'What a season from {d}', 'No more maths needed, {d} did it'],
  lead: ['Top of the championship! Keep it going {d}', '{d} leads the world championship. Love to see it', 'Enjoy this one {d}', 'Deserved, {d} has been so consistent', 'Now comes the hard part, staying there', 'What a title fight this is turning into'],
  titleOut: ['That’s a shame, they gave it everything', 'Still plenty to race for', 'Next year is their year', 'It was a good fight while it lasted', 'And then there were fewer'],
  title: ['CHAMPION. What a season', 'A worthy champion', 'History made', 'Take a bow', 'Goosebumps', 'Thoroughly earned', 'Nobody worked harder for it', 'I’m not crying, you’re crying', 'What a year, {d}'],
  titleTeam: ['Champions! Everyone at {t} earned this', 'What a car, what a team', 'This one is for everyone in the factory', 'Take a bow, {t}', 'The best team on the grid this year'],
  youPost: ['Let’s go!', 'We are with you', 'Proud of you', 'One race at a time', 'Big things coming', 'Can you sign my cap at the next race?', 'Go and get it', 'Love the confidence', 'Bring it home', 'Been a fan since day one', 'Keep that energy', 'We’ll be cheering on Sunday', 'You’ve made a lot of us very happy this year', 'Hello from a new fan', 'See you at the next one!'],
  start: ['Here we go!', 'Lights out! Everyone through turn one please', 'Heart rate through the roof already', 'Best five seconds in sport', 'Snacks ready, phone away', 'Clean start please, everyone', 'Let’s go racing!', 'Good luck to all of them'],
  ratings: ['Fair ratings this time', 'I had my driver a point higher', 'Voted as soon as it opened', 'The midfield deserves higher marks', 'Tough crowd this week', 'Can’t argue with the top of the list'],
  calendar: ['Booking my tickets', 'Can’t wait to see that one', 'Good news for the fans over there', 'Love a bit of variety on the calendar', 'My weekends are planned then', 'Is there a race near me yet?'],
  milestone: ['Congratulations {d}!', 'What a career', 'How time flies', 'Well earned', 'The numbers keep going up', 'Here’s to many more'],
  review: ['What a year that was', 'I’d watch that season again from the start', 'So many good races this year', 'Thanks for a brilliant season everyone', 'How long until the next one starts?', 'A season to remember'],
  preseason: ['Nearly there, I’ve missed this', 'Everybody is a contender before the first race', 'I have a good feeling about {d} this year', 'Can’t wait for the season to start', 'Who has seen the new cars yet? They look great', 'This is the year for {d}', 'Good luck to {d} this season'],
  joinB: ['what a weekend', 'what a season this is', 'I loved every minute'],
  joinA: ['and', 'plus', 'also', 'and yes,'],
};
/** Slang, for the one fan in ten who writes in it. */
const SF_SLANG_LINES = { winFor: ['{d} cooked everyone today', 'peak {d}, nothing else to say', '{d} is him', 'that was elite'], youPost: ['unbothered king', 'main character energy', 'the aura'], general: ['F1 is so back', 'this sport has me in a chokehold'], pole: ['{d} said watch this', 'that lap was clean, no cap'] };

/*
  Comments under an interview answer what was asked and what was said. Each question is matched to a topic here (the press
  questions come from mediaAngles, templateQuestions, the pen and the follow-ups; the AI's are free text, so the words
  decide), the answer to a tone, and the lines for the two are mixed. `say` fits any answer; `other` is the other driver's
  fans, `otherMad` the same when you blamed their driver.
  Tones: sorry (owned up), blame (the other driver's fault), calm (no hard feelings), joy, careful, low, up (confident).
*/
const SOC_TOPICS = [
  ['champion', /world champion!|you're the world champion|won you this title|won the title/i, {
    say: ['World champion! It still sounds unreal', 'Congratulations champ, enjoy every second', 'What a season {d}, you earned this', 'Thank you for this year, {d}'],
    joy: ['You can hear how much the title means to {d}', 'Soak it in {d}, you are the champion of the world'], low: ['Get some rest champ, you’ve earned it'], up: ['Go and win another one, {d}'] }],
  ['homewin', null, {
    say: ['A home win and an interview like that. I’m in bits', 'You can hear what winning at home means to {d}', 'The whole country is proud of you, {d}', 'Home race, home win. Nothing beats it', 'I was in the crowd. {d}, that was the best day of my life', 'They will be talking about this home win for years', 'Thank you for giving us a home win, {d}'],
    joy: ['{d} still can’t believe the home win, and neither can I', 'That smile after winning at home. Priceless'] }],
  ['home', /home (race|crowd|fans|grand prix|soil)|at home/i, {
    say: ['The home crowd is going to be so loud for {d}', 'We’ll all be there for you {d}, home race or not', 'Racing at home must be the best feeling', 'Do it for the home fans, {d}', 'Flags are ready for {d}’s home race'],
    joy: ['You can tell how much the home race means to {d}', 'This is why we love {d}. Never forgot home', 'Had a tear in my eye reading that. Home is home', 'The support at home is all for you, {d}. Enjoy it'], low: ['Whatever happens, you’ve made us proud at home, {d}'], careful: ['No pressure {d}, just enjoy your home race'], up: ['A home win would be something. I believe'] }],
  ['sorry', /contact|collision|collided|touched on lap|ran into|nowhere to go|lost it (on|right)|hit you|gave you a tap|cleared the air|settled with|spoken to .* (since|about)|about .* after today|stewards|penalt/i, {
    say: ['Hope {d} and {o} have a chat and move on', 'Contact like that is part of racing', 'Good that {d} talked about it openly', 'Glad nobody was hurt'],
    sorry: ['Owning it like that takes character. Respect, {d}', 'No excuses, just holding a hand up. Good on you {d}', 'Everyone makes mistakes, not everyone admits them', '{d} taking the blame without being asked twice. Class'],
    blame: ['With {d} on this one', '{d} is right, there was nowhere to go', 'Saw it the same way as {d}', 'Good, {d} said it how it was'],
    calm: ['Love that there are no hard feelings between {d} and {o}', '“{q}” That’s how you deal with contact', 'Grown-up answer about {o}. Hard racing and a handshake', 'Good to see {d} keep it on the track'],
    low: ['You can hear it still hurts, {d}. Next one', 'Tough one to take. Chin up {d}'],
    other: ['{o} fan here. Fair words from {d}', 'Still think {o} deserved better, but okay', 'As a {o} fan I’d have liked a bit more from {d}', 'Let’s see them both finish next time, says this {o} fan'],
    otherSorry: ['{o} fan here. Apology accepted, {d}', 'Was angry about {o}’s race, but fair play for owning it', 'That’s all us {o} fans wanted to hear. Thanks {d}'],
    otherMad: ['Come on, {o} had that corner', 'Easy to blame {o}, {d}. Watch it again', '{o} was not the problem there, {d}', 'So it’s {o}’s fault now? Not how I saw it'] }],
  ['dnf', /a dnf|what happened out there|how costly|bounce back|early end|retire[ds]?\b.*today/i, {
    say: ['Feel for you {d}, that was a rough one', 'We go again {d}', 'One bad race doesn’t change anything', 'Head up {d}, the pace is there', 'Can’t win them all. On to the next'],
    sorry: ['Saying sorry after a day like that. Class from {d}', 'Own race ruined and still thinking of the others. Respect {d}'], low: ['You can hear how much that one hurt {d}', 'Gutted with you {d}'], blame: ['Nothing {d} could do about that one'], up: ['That’s the spirit {d}, bounce back next time'], calm: ['Good attitude after a day like that, {d}'] }],
  ['dotd', /driver of the day/i, {
    say: ['Driver of the Day, and rightly so', 'I voted for you {d}!', 'Happy the vote went to {d}', 'The fans know a good drive when they see one'], up: ['Best drive of the season? I’d say so too'], careful: ['Too modest {d}, that was special'] }],
  ['firstwin', /first (grand prix|formula 1) (win|podium)/i, {
    say: ['The first of many, {d}', 'You never forget your first. Congratulations {d}', 'Been waiting for this day, {d}!', 'Crying happy tears for {d}'] }],
  ['pole', /pole position!|first formula 1 pole|another pole/i, {
    say: ['That pole lap was special, {d}', 'I could listen to {d} talk through that lap all day', 'Now turn that pole into a win', 'Watching the onboard of that pole again'],
    joy: ['“{q}” What a pole, {d}', 'Love hearing {d} this excited about a lap'], careful: ['Right attitude. Pole is only half the job'], up: ['Confident after pole, as you should be {d}'] }],
  ['nearpole', /off pole|last bit of time|on the grid for|where the car belongs|final runs|front-row|most time in|tyres where you wanted|track change through|usually qualifies|qualifying battle|long-run pace|plan for the start|worried about behind/i, {
    say: ['Can’t wait for the race, {d}', 'Sounds like {d} got everything out of that car', 'Race day is where it counts', 'Good luck for the race {d}'],
    low: ['Don’t be too hard on yourself {d}', 'Saturdays like that happen. Show them in the race {d}'], joy: ['{d} sounds happy with the car. Good sign for the race'], up: ['If {d} is this confident about the race, so am I'], careful: ['Honest answer about qualifying, I like that'] }],
  ['qout', /^(you went )?out in s?q|didn't make it past/i, {
    say: ['Tough session, but you can fight back in the race {d}', 'Recovery drive loading', 'Nothing is lost yet {d}, points are still possible'], low: ['Feel for you {d}. Tomorrow is a new day'] }],
  ['streakend', /(run|streak) of .* ends|winning run ends|won last time out|but didn't win|slipped away/i, {
    say: ['No run lasts forever. What a run it was', 'Still proud of you {d}', 'You win some, you lose some. Next one {d}'], low: ['You can tell {d} hates losing. Good'] }],
  ['streak', /in a row|momentum|this run going|keep the run/i, {
    say: ['What a run {d} is on', 'Keep it going {d}!', 'Don’t jinx it, but I think there’s another one coming', 'Every week I tune in and {d} delivers'],
    up: ['“{q}” Yes {d}, make it another one', 'Love that {d} isn’t hiding from the streak', 'The momentum is real'], careful: ['Keeping it calm in the middle of a run like this. Smart', 'One race at a time and the streak takes care of itself'], joy: ['{d} enjoying this run as much as we are'], low: ['Even if the run ends there, what a run {d}'] }],
  ['climb', /places made up|find (all those|the) places|from .* on the grid to|gone even further|overtakes today|passes\. is that|places on the opening lap|by the end of lap one/i, {
    say: ['{d} coming through the field is my favourite thing to watch', 'Where others settle, {d} attacks', 'All those places gained. What a drive', 'Put that climb on the highlight reel'],
    low: ['Even when qualifying goes wrong, {d} fixes it in the race', 'Fair play for admitting qualifying wasn’t good enough, {d}'], up: ['{d} knew the race pace was there. So did we'], careful: ['Modest about a drive like that. Typical {d}'] }],
  ['drop', /where did it go wrong|lost .* places|why the drop|results have dipped|what was missing|what went wrong/i, {
    say: ['Not your day {d}, it happens', 'Back to it next time', 'We know what you can do {d}'], low: ['Honest about a bad day, I respect that', 'Thanks for not making excuses {d}'] }],
  ['battle', /real battle|wheel to wheel|that fight like|came out on top against|got the better|make it stick|battle with|enjoy racing|rivalry|archrival|between you two/i, {
    say: ['That fight with {o} was the best part of the race', 'More of {d} against {o} please', '{d} and {o} side by side, I was on my feet', 'Clean, hard racing. Credit to both {d} and {o}'],
    joy: ['You can tell {d} loved that fight with {o}', '“{q}” It was fun to watch, too'], calm: ['Good to hear {d} say it was fair between them'], up: ['{d} isn’t scared of {o}, and I love it'],
    other: ['{o} fan here, great battle {d}', 'Respect from a {o} fan. That was brilliant', 'Next time it goes {o}’s way!'] }],
  ['lead', /lead the world championship|hunted|top of the standings|clear at the top|points ahead of|can they catch you/i, {
    say: ['Leading the championship suits {d}', 'Stay focused {d}, we believe in you', 'Championship leader! Never gets old', '{d} on top of the standings. Keep it there'],
    careful: ['Not getting carried away with the lead. That’s how titles are won', 'Good, {d} knows {o} is still a threat', 'Respecting {o} like that says a lot about {d}', 'Taking it race by race. Smart'], up: ['Keep attacking {d}, don’t sit on that lead', '“{q}” This is what a champion sounds like'], joy: ['Right where you belong, {d}'], low: ['You’ve got this {d}, the lead is yours to keep'] }],
  ['chase', /points? (behind|apart)|close it|make that up|is that a target|two-way fight|for the title|title (hopes|fight)|how far up|in the championship|wrap up the title|cut the gap|moved ahead of you|championship lead off you|no longer leading|defending champion/i, {
    say: ['The title fight is on and {d} is right in it', 'Every point counts from here {d}', 'I believe in you {d}', 'Keep pushing, {d}'],
    up: ['“{q}” Love it {d}', '{d} isn’t hiding from the title talk anymore', 'That’s the ambition I want to hear'], careful: ['Keeping expectations in check, but we all know what {d} is capable of', 'One weekend at a time and it will come', '{d} respects the competition. Good sign'], low: ['It’s not over {d}, keep pushing'] }],
  ['weather', /weather|\bwet\b|\brain/i, {
    say: ['Driving in that takes serious skill', 'Tricky conditions and {d} kept it together', 'I was watching the sky the whole race'], up: ['{d} made the right call on the tyres', 'Spot on call in those conditions, {d}'], low: ['The rain catches everyone out, even {d}'], careful: ['Hard to get the tyre call right when it’s changing like that'], plain: ['Hard call to make with the weather changing. Good insight from {d}'] }],
  ['strategy', /strategy|tyre calls|stops? today|pitted under|safety car came out|holding up in the final stint/i, {
    say: ['Interesting to hear how the strategy looked from inside the car', 'The pit wall doesn’t get enough credit', 'I love it when drivers explain the tyres'], up: ['Great call from {t} today', 'The strategy worked and {d} made it work'], low: ['{t} will learn from that one'] }],
  ['passing', /hard was it to pass|overtaking|drive in traffic/i, {
    say: ['Following another car is hard work, {d} makes it look easy', 'Interesting to hear what it’s like in traffic', 'Passing there is an art'] }],
  ['beaten', /beat you today|came out ahead today|beat you in/i, {
    say: ['{o} had the better day, {d} will have the next one', 'It’s good for the sport when these two trade places'], low: ['You can tell that one stings, {d}. Use it', 'It should sting. That’s why {d} is so good'], blame: ['{d}’s race was ruined before the fight with {o} even started'], calm: ['Gracious about {o}. Respect'],
    other: ['{o} fan here, good sportsmanship {d}'] }],
  ['beat', /ahead of .*(again|sprint)|finished ahead of|one up on/i, {
    say: ['Ahead of {o}, that’s what we like to see', 'Beating {o} is never easy. Well done {d}'], careful: ['Classy about {o}. That’s how it should be', '{d} knows {o} will be back'], low: ['Respect for being fair to {o} there'], up: ['{d} has {o}’s number this year'], calm: ['Love the respect between {d} and {o}'],
    other: ['Classy words about {o}. Thanks {d}', '{o} will be back, but well done {d}'] }],
  ['result', /sum up your afternoon|from the cockpit|how do you rate it|race winner|moment of the race|result could be better|lights to flag|better than|outperforming|-quickest car|fastest lap|say to you on the radio|how good does that feel/i, {
    say: ['Enjoyed every lap of that, {d}', 'Thanks for a great race, {d}', 'More of that please, {d}'],
    joy: ['“{q}” says it all', 'That’s a happy driver right there'], low: ['Plenty to build on, {d}'], careful: ['Feet on the ground, I like it'] }],
  ['sprint', /sprint/i, {
    say: ['Good to get some racing in before the big one', 'Now for the Grand Prix, {d}', 'The sprint was just the warm-up'], up: ['{d} sounds ready for the Grand Prix', 'If the pace is that good, I can’t wait for the Grand Prix'], low: ['The Grand Prix is the one that counts {d}'] }],
  ['mate', /team-?mate|your two drivers|measure up against/i, {
    say: ['Good to see {d} and {o} pushing each other', '{t} is lucky to have both of them'], calm: ['Healthy respect inside the team, love it'] }],
  ['rumour', /rumou?r|linked|linking|contract|new deal|signing|your last season|reports|why this move|have you spoken to/i, {
    say: ['Let the driving do the talking, the rest will follow', 'Wherever {d} goes, I’m following', 'Not reading anything into it. Focus on the racing'], up: ['Interesting answer. Very interesting'], careful: ['Keeping the cards close. I would too'] }],
  ['here', /won here|your last visit|last time here|wins here|favourite track|here (a year ago|in \d{4}|last year)|suits you|this place|track do you enjoy|demons|raced here|raced on|know about the (place|track)|back on the calendar|first visit|last year here/i, {
    say: ['Can’t wait to see {d} around here', 'One of my favourite weekends of the year', 'Great track, great driver'],
    up: ['{d} knows what that car can do here, and isn’t shy about it', 'Love the confidence. I’d be disappointed with less too'], joy: ['You can tell {d} loves this place', '“{q}” This is why {d} is so good here'], careful: ['Fair enough, this track can bite'], low: ['This time it will go better {d}, I can feel it', 'Just bring it home this time {d}', 'A finish here would already feel like a win'] }],
  ['goals', /success look like|\bgoals?\b|what grade|verdict|halfway|target this time|expecting from|good weekend look|rate your chances|team to beat|winter|rerun one weekend|realistic|where you expected/i, {
    say: ['Good to hear a plan, {d}', 'Realistic and ambitious, I like it', 'Looking forward to seeing it on track'], up: ['Aim high {d}', 'Love the ambition'], careful: ['Keeping expectations sensible. Fine by me'], low: ['It will come {d}, give it time'] }],
  ['team', /fight with|upgrades|\bthe team\b/i, {
    say: ['{t} and {d} are a great match', 'The whole team is pushing, you can feel it'] }],
];
/** For an answer no topic fits. */
const SOC_IV_ANY = {
  say: ['Good interview, thanks for asking proper questions', 'Always worth listening to {d}', 'Good answer from {d}', 'Love how open {d} is in these', 'Nice to hear from {d}'],
  quote: ['“{q}” Well said {d}', '“{q}” That’s a good answer', '“{q}” I like that'],
  short: ['“{q}” Short and sweet', '“{q}” That’s the whole interview, and it’s perfect', '{d} keeping it short today'],
  none: ['{d} skipping that question, fair enough', 'Not every question needs an answer', 'Didn’t think {d} would answer that one'],
  team: ['Always thinking of the team. That’s why they love {d} at {t}'],
};
const socPlain = (n) => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** The other driver a piece of text is about: the first one named in it, by surname or first name. */
function socNamed(s, text, not) {
  const t = ` ${socPlain(text)} `; let best = null, at = 1e9;
  for (const d of gridIds(s)) {
    if (d === not) continue; const n = dName(s, d);
    for (const w of [socPlain(lastName(n)), socPlain(n).split(' ')[0]]) { if (w.length < 3) continue; const k = t.indexOf(` ${w} `); if (k >= 0 && k < at) { best = d; at = k; } }
  }
  return best;
}
/** How an answer sounds. */
function socTone(q, a) {
  const t = String(a || '').trim().replace(/’/g, "'"); const n = t.split(/\s+/).filter(Boolean).length;
  if (!n || /^no comment|rather not|next question/i.test(t)) return 'none';
  if (/\b(sorry|apologi[sz]e|my (fault|mistake|bad)|(that's|that is|it's|was) on me|i took (him|her|them|\w+) out|i got it wrong)\b/i.test(t)) return 'sorry';
  if (/\b(turned in on|(he|she|they) (hit|tagged|pushed|squeezed|clipped|ran into)|(hit|pushed|ran|tagged|clipped) (me|us)|got tagged|(his|her|their) fault|left (me )?no (room|space)|closed the door|unfair)\b/i.test(t)) return 'blame';
  if (/no hard feelings|\bclean\b|it's racing|that's racing|racing incident|these things happen|in the past|accidental|no disrespect|fair (fight|race|and square)|hard but fair|we('ll| will) (talk|chat)/i.test(t)) return 'calm';
  if (/can they catch you/i.test(q) && /^(easily|yes|of course|maybe|sure)/i.test(t)) return 'careful';
  if (/incredible|amazing|means? (a lot|so much|everything)|can ?'?t (begin|believe|fathom)|cannot believe|\bproud|\bspecial\b|dream|\bperfect\b|\blove\b|\bfun\b|stunned|\benjoy|\bhappy\b|speechless|unreal|back home/i.test(t)) return 'joy';
  if (/race by race|weekend by weekend|one (race|weekend|step|session) at a time|step by step|take it|never count|long (way|season)|bigger risk|can ?'?t rest|too early|let's (just )?see|we'll see|see how it goes|a bit surprised|not at all|my main competitors?/i.test(t)) return 'careful';
  if (/would be (pretty |very )?disappointed/i.test(t)) return 'up';
  if (/disappoint|unfortunate|struggl|not (ideal|good enough|great)|\bsting|\bhurts?\b|frustrat|gutted|underdeliver|\brough\b|\btough\b|difficult|didn't have|wasn't there|\bworse\b|secondary/i.test(t)) return 'low';
  if (/\baim|\bgoal\b|have the (car|pace)|think so|guess so|\byes\b|\byeah\b|definitely|of course|confident|\bstrong|hopefully|favou?rite|\bwin\b|\btitle\b|attack|easily|deserve/i.test(t)) return 'up';
  return n <= 3 ? 'short' : 'plain';
}
/** A short quote from an answer, or null when no sentence of it is short enough to stand on its own. */
function socPickQuote(a) {
  const t = String(a || '').replace(/\s+/g, ' ').replace(/ (['’]\w)/g, '$1').trim();
  const S = t.split(/(?<=[.!?])\s+/).map(x => x.replace(/^(?:(?:um|uh|yeah|so|well|and|but)[, ]+)+/i, '').trim()).filter(x => x.length >= 6 && x.length <= 70 && !/[,;–-]$/.test(x) && !/\b(\w+), \1\b/i.test(x));
  const x = S.sort((p, q) => Math.abs(p.length - 34) - Math.abs(q.length - 34))[0]; if (!x) return null;
  const y = x[0].toUpperCase() + x.slice(1); return /[.!?]$/.test(y) ? y : y + '.';
}
/**
 * What people can say about one question and its answer: { topic, tone, o (the other driver), mine: [lines], other: [lines] }.
 * ev: { home (it's a home race weekend), homeWin (and it was won), lastHomeWin (the race before was won at home) }.
 */
function socQaLines(s, who, q, a, ev = {}) {
  const tone = socTone(q, a); const A = String(a || '').trim(); const Q = String(q || '').replace(/’/g, "'");
  if (tone === 'none') return { topic: 'none', tone, o: null, mine: SOC_IV_ANY.none, other: [] };
  const o = socNamed(s, Q, who) || socNamed(s, A, who);
  const homeA = /\bhome (race|crowd|fans|win|soil)|\bat home\b/i.test(A), homeQ = /\bhome (race|crowd|fans|win)|\bat home\b/i.test(Q);
  const aboutWin = /\bwin\b|\bwon\b|\bwins\b|sum up|goes through your mind|what does it feel|race winner/i.test(Q);
  let key = (ev.homeWin && (homeQ || homeA || aboutWin)) || (ev.lastHomeWin && homeA && /winn?ing|\bwon\b|\bwin\b/i.test(A)) ? 'homewin' : homeQ || homeA ? 'home' : null;
  // an apology or blame belongs with the contact, whatever was asked
  if (!key && (tone === 'sorry' || tone === 'blame') && o && !/dnf|beat you/i.test(Q)) key = 'sorry';
  const T = (key ? SOC_TOPICS.find(t => t[0] === key) : SOC_TOPICS.find(t => t[1] && t[1].test(Q))) || null;
  const L = T?.[2] || null; const mine = [];
  if (L) { const own = L[tone] || []; mine.push(...own, ...own, ...L.say); if (['joy', 'up', 'calm', 'plain'].includes(tone)) mine.push(SOC_IV_ANY.quote[0]); }
  else mine.push(...SOC_IV_ANY.say, ...SOC_IV_ANY.quote);
  if (tone === 'short') mine.push(...SOC_IV_ANY.short);
  if (/\bthe (team|guys|crew|factory|engineers|mechanics)\b|everyone (back )?at/i.test(A)) mine.push(...SOC_IV_ANY.team);
  const other = !L || !o ? [] : tone === 'sorry' && L.otherSorry ? L.otherSorry : tone === 'blame' && L.otherMad ? L.otherMad : L.other || [];
  return { topic: T?.[0] || 'any', tone, o, mine, other };
}
