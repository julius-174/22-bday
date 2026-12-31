// =====================================================================
//  YOUR CONTENT: photos, notes, music and the letter all live here.
//
//  How to add a photo: put the image in its folder (for example
//  photos/cafe/) and add one line to that world's list below:
//      { photo: 'photos/cafe/coffee.jpg', note: 'the first time we went for coffee' },
//  Remove a line to remove the photo. File names must match exactly,
//  including capital letters (Photo1.JPG is not photo1.jpg).
//
//  How to add music: put the audio file (MP3 is safest) in the music/
//  folder and write its path next to the world, like 'music/hill.mp3'.
//  Leave it as '' for no music. Every track loops and fades in and out.
// =====================================================================
export const CONTENT = {

  // the button you see first (it's needed so the browser lets the music play)
  startButton: 'coz idk how to make music play without a button being pressed lol',

  music: {
    hill: '',      // the start and the hill
    cafe: '',      // <- YOUR CAFÉ SONG GOES HERE, e.g. 'music/cafe.mp3' (loops; fades in as you enter, out as you leave)
    museum: '',
    mandir: '',
    cinema: '',    // the quiet song while you walk around; the film's own sound is further down, under cinema
    tree: '',
    club: '',
    balcony: '',
  },

  // the little note stuck on each door
  doorNotes: {
    cafe: 'a little note for the café door',
    museum: 'a little note for the museum door',
    mandir: 'a little note for the mandir door',
    cinema: 'a little note for the cinema door',
    tree: 'a little note for the wishing-tree door',
    club: 'a little note for the club door',
  },

  // photos for each world (used from the sessions that build each world)
  photos: {
    // The café has room for 11: 5 table menus, 5 frames upstairs and 1 above the fireplace.
    // 'where' is optional: 'menu', 'wall' or 'fireplace'. Without it, photos fill the
    // menus first, then the wall, then the fireplace. The first menu is the special
    // "reserved for you" window table. Spots with no photo stay hidden.
    // (While this list is empty, every spot shows a "your photo here" sample.)
    cafe: [
      // { photo: 'photos/cafe/1.jpg', note: 'your note here' },
      // { photo: 'photos/cafe/2.jpg', note: 'your note here', where: 'fireplace' },
    ],
    // The museum has room for 20: 12 in the great hall, 4 in the sculpture room, 3 in the
    // fossil room and 1 special one above the key at the far end. 'where' is optional:
    // 'hall', 'sculpture', 'fossil' or 'special'. Without it they fill up in this order:
    // special, hall, sculpture, fossil. The note goes on the plaque beside the photo.
    museum: [
      // { photo: 'photos/museum/1.jpg', note: 'your note here' },
    ],
    // The mandir has room for 10, along both sides of the courtyard (filled from the entrance
    // inwards). Each photo shares one carved panel with its note, engraved right beside it.
    // Notes up to about 40 words fit in full; longer ones end in … and open with a click.
    mandir: [
      // { photo: 'photos/mandir/1.jpg', note: 'your note here' },
    ],
    // The cinema's film: as many photos as you like, shown in this order. Each one stays for
    // 3.5 seconds with its note underneath like a subtitle (short notes are easiest to read in time).
    cinema: [
      // { photo: 'photos/cinema/1.jpg', note: 'your note here' },
    ],
    tree: [],
    // The photo booth's strip has room for about 15, printed in this order, with each note handwritten under its photo.
    club: [
      // { photo: 'photos/club/1.jpg', note: 'your note here' },
    ],
  },

  // the wish floating above the prasad in the mandir
  mandir: {
    wish: 'For Amrita, may all her wishes come true, may she get all she could ever want, may her happiness outweigh her sorrows manyfold',
  },

  // the sign in front of the T. rex
  museum: {
    sign: 'Tyrannosaurus rex\nlate Cretaceous, about 66 million years old\nplease do not feed',
  },

  // the cinema
  cinema: {
    film: '',                                   // <- THE FILM'S SOUND GOES HERE, e.g. 'music/film.mp3' (plays while the photos are on)
    seconds: 3.5,                               // how long each photo stays
    curtain: 'Ladies and Gentlemen, get ready for the film of the year with over 69(heh) wins',   // the glowing pink writing
    reserved: 'Reserved for Amrita',            // floats above the best seat
    thanks: 'Thank you',                        // the last thing on the screen
    thanksNote: '',                             // optional: a smaller line under it
  },

  // the club
  club: {
    dance: 'click to dance',                                      // the button on the dance floor
    drink: 'For Amrita',                                          // floats above her drink at the bar
    bartender: [                                                  // what he says when she drinks it, one after the other
      "dont worry, Samarth's paid for it already",
      'He also asked you to go check out the photo booth',
    ],
    neon: 'cheers',                                               // the neon sign above the bar
    strip: 'for Amrita',                                          // written at the bottom of the photo strip
  },

  // the café's chalkboards
  cafe: {
    easel: 'welcome in ☕',                       // the little board by the door
    special: 'your note goes here',              // "today's special" on the big board behind the counter
    ambience: '',                               // optional: a quiet chatter sound, e.g. 'sounds/cafe.mp3'
  },

  // the balcony and the ending
  balcony: {
    button: "you're the best <3",                // the button at the end of the letter; clicking it starts the finale
    song: '',                                   // <- THE FINALE'S SONG GOES HERE, e.g. 'music/finale.mp3' (plays once, from the start)
    wish: 'Happy Birthday, Amrita❤️',            // huge, in the sky
    note: 'Happy Birthday Ammu, I love you <3', // glows above Suhani's head
    goodbye: 'hurry back to me oki',            // the last words, on black
    seconds: 0,                                 // when the picture starts to fade: 0 = just before the song ends (or after a minute without a song)
  },

  // the letter on the giant scroll (keep the backticks ` at the start and end;
  // leave an empty line between paragraphs)
  letterTitle: 'Happy birthday',
  letter: `Your letter goes here.

Write as many paragraphs as you like.`,
};
