# Guillermo Ramos

[Write in the sky](https://guillermoramos.dev/) · [Español](https://guillermoramos.dev/es/)

Lift the sun above the letters to see [an eclipse](https://guillermoramos.dev/?light=498-189). Drag through [a storm](https://guillermoramos.dev/?storm) to write with lightning. On release the flock borrows that shape before returning to the signature. The share arrow carries the sky and the gesture into a link.

To use the keyboard, tab to the sun or moon and move it with the arrow keys. Enter changes the sky. The footer pauses the scene and controls the sound. The sky respects reduced motion on arrival.

## Inside the flight

- [The bay](src/horizon.ts) draws the atmosphere, islands, stars and wave reflections in WebGL 2. The shader samples random numbers and a periodic density field computed at startup. A smaller Canvas 2D renderer covers startup and devices without WebGL.
- [Weather](src/weather.ts) branches discharges along a gesture or between cloud and sea. The same gesture anchors a flash in the water, sends a gust through the flock and shapes its next flight.
- [Formation](src/formation.ts) samples a text or pen mask into a repeatable set of destinations. A second set traces the swift.
- [Local time](src/hours.ts) starts the bay on the Mazatlán clock. Sunrise and sunset use an approximate seasonal model. Open the clock to scrub the day. The view uses an artistic path for the sun and moon. A [lighthouse and fishing boat](src/harbor.ts) exchange the initials G and R in light when the flock takes off.
- [Motion](src/flock.ts) steers the flock through an entrance and four [flight paths](src/choreography.ts). A [velocity field](src/wake.ts) carries disturbance from a pointer or thunderbolt into neighboring air. Each bird returns to its own destination.
- A [light meter](src/meter.ts) samples the sky in a 128 × 72 buffer before compositing. The [palette](src/light.ts) follows brightness and temperature at each bird’s position. Still images and movies use the same approach.
- [Wings](src/wings.ts) draws an atlas of wing positions and banks in memory. WebGL 2 renders the flock in one instanced draw, with a Canvas 2D path for other devices.
- [Links](src/keepsake.ts) encode text or pen strokes in the URL fragment. A point takes three bytes, including the pen-lift flag. Large drawings retain their endpoints and sharpest bends. A [drawn flight](src/gestures.ts) adds 32 pairs of six-bit coordinates sampled at equal distances. Weather and light position use the query string. The gesture and personal message stay in the fragment, readable by anyone with the link.
- [Sound](src/sound.ts) synthesizes surf, thunder and wingbeats in the browser after you turn the sound on.
- [Film](src/movie.ts) loads the encoder on demand and samples at fixed intervals. This keeps timing consistent even if a frame takes longer to render than to play.

## Local preview

Use Node.js 22, run `npm ci`, then `npm run dev`. Open [localhost](http://127.0.0.1:4173/). Restart after changes. Run `npm test` to verify the flight data, `npm run check` to check types and `npm run build` to produce the static site in `dist/`.

Built with AI assistance. The interactive landscape is generated in the browser. The social preview is a screenshot. Manrope and Figtree are distributed under the [SIL Open Font License](static/fonts/).
