# Word Tectonics

[![A letter slides under a crack in the word TON, is pushed up to make TORN, then THORN, then THORNY, while a mountain rises behind and gets a flag](docs/climb.webp)](https://quentin-drucker.github.io/word-tectonics/)

A daily word puzzle in 3D. Start with a small word on the surface, slide the layer of rock beneath it, and push one letter up through a crack. The plates collide, the letter joins the word, and the mountain grows. Every step must make a real word, and only one word reaches the summit.

**[Play it](https://quentin-drucker.github.io/word-tectonics/)**

## What you can do

- **Play on a phone or a computer.** The controls move to suit the screen, upright or sideways.
- **Climb today's word.** A new one arrives every day at midnight, your time. The week gets harder as it goes, with up to five layers on Sundays.
- **Go back to any earlier day.** *Daily words* is a calendar of every past word, starting December 1, 2026. Finished days show their answer.
- **Pick another word.** The *Catalog* has 573 more, none of them daily words, from two-layer Hills to five-layer Giants. Choose one, or press *Pick one for me*.
- **Play it again.** *Play again* on a finished or revealed word puts every layer back. Your best result, the one with the fewest hints and then the fewest wrong pushes, is kept.
- **Share your result.** *Share result* opens the share sheet on a phone and copies on a computer. It has one line for each step: 🟥 for a wrong try, 💡 for a hint, 🟩 when it worked. The link opens the same word, and the answer is never in it:

  ```
  ⛰️ Word Tectonics, Dec 25
  I grew RIG into a 7-letter word, one letter at a time.

  1️⃣ 🟩
  2️⃣ 🟥🟥🟩
  3️⃣ 💡🟩
  4️⃣ 🟩

  🟥 2 wrong tries  💡 1 hint

  Can you find it? https://quentin-drucker.github.io/word-tectonics/#d25
  ```
- **Stop and come back.** Finished and half-finished climbs are saved in your browser.
- **Get unstuck.** *Hint* names the right letter, then the right crack, and tells you when a word is a dead end. If you give up, press *Reveal word* twice to see the answer. It does not count as finished until you climb it yourself. *Undo* and *Start over* cost nothing, and *Start over* can itself be undone.

## Controls

| | Slide | Push up | Undo |
|---|---|---|---|
| Mouse or touch | Drag a letter sideways | Drag it upward and let go | Undo button |
| Buttons | Left and right arrows | Push up | Undo button |
| Keyboard | Type a letter to pick it, then the left and right arrow keys | Up arrow or Enter | Backspace |

## How it works

- `src/game.js` holds the rules: inserting letters, finding every reachable word, hints and dates.
- `tools/build-puzzles.js` makes the puzzles. It takes a common word apart one letter at a time through other common words, hides each letter among four others, and keeps a puzzle only if exactly one word in the 14,000-word dictionary can reach the top. The puzzle file holds no answers.
- `src/terrain.js` is the mountain: a height field raised where each letter came up, drawn like a survey map with contour lines, elevation tints and hillshading.
- `src/rocks.js` paints the layers in the colors of the geologic time scale, with patterns modeled on those of geological surveys.
- `src/sound.js` synthesizes every sound, including the struck stones.

980 daily words are prepared, through August 6, 2029. No answer repeats, and from day 29 on no word returns within 100 days, not even as a step on the way up. Answers that look alike or share a root are kept apart too. After that the game makes its own: `remake` in `src/game.js` takes the answers in the same order and hides each one under new letters. The day number alone decides them, so everyone gets the same puzzle, and each is checked to have exactly one summit. Nothing has to run or be updated for that. To add more prepared words, append a stage to the generator before that date; a test fails if a published puzzle changes.

## Run it

```
npm install
npm run dev
npm test
```

Built with [Three.js](https://threejs.org), [Overpass](https://overpassfont.org) and Libre Caslon Text. The word list comes from [SCOWL](http://wordlist.aspell.net) ([notice](src/words.LICENSE.txt)), kept to words that are also in [an-array-of-english-words](https://github.com/words/an-array-of-english-words).
