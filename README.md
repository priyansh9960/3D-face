# Face view

An interactive 3D head built from one photo.

    npm install
    npm start        # http://localhost:8417 (another port: node serve.mjs 9000)

`public/` is the finished site and can be put on any static host. Run `npm run build` first if you changed `src/`.

- `src/` renderer, hair, clothes, speech shapes and interface; `post.js` holds occlusion, light beams, motion blur and colour grading, `world.js` the sky light, ground and particles
- `tools/` Python scripts that fit the head to the photo and write `public/data/`

The head shape and expressions come from ICT-FaceKit (USC Institute for Creative Technologies, MIT licence, see `public/data/LICENSE-ICT-FaceKit.txt`).
