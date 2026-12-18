# Guillermo Ramos

[Write in the sky](https://guillermoramos.dev/) · [Español](https://guillermoramos.dev/es/)

Drag through the letters to scatter the flock. Release it to see the mark in the corner take flight. Send a drawing by copying the link after you fly it.

## Inside the flight

- [Formation](src/formation.ts) samples a text or pen mask into a repeatable set of destinations. A second set traces the swift.
- [Motion](src/flock.ts) blends these destinations with a rolling, twisting ribbon. Pointer deflections decay independently for each bird.
- [Wings](src/wings.ts) draws an atlas of wing positions and banks in memory. WebGL 2 renders the flock in one instanced draw, with a Canvas 2D path for other devices.
- [Links](src/keepsake.ts) encode text or pen strokes in the URL fragment. A point takes three bytes, including the pen-lift flag. Large drawings retain their endpoints and sharpest bends. Anyone with the link can read the message.
- [Sound](src/sound.ts) synthesizes surf and wingbeats in the browser after you turn the sound on.
- [Film](src/movie.ts) loads the encoder on demand and samples at fixed intervals. This keeps timing consistent even if a frame takes longer to render than to play.

## Local preview

Use Node.js 22, run `npm ci`, then `npm run dev`. Open [localhost](http://127.0.0.1:4173/). Restart after changes. Run `npm run check` to check types and `npm run build` to produce the static site in `dist/`.

Built with AI assistance. The two sky plates were generated with OpenAI ImageGen. The social preview is a capture of the rendered scene. Manrope and Figtree are distributed under the [SIL Open Font License](static/fonts/).
