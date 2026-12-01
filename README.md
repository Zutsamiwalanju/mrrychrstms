# Merry Christmas, Mahal

A 3D snow globe Christmas letter. Tap the globe or shake your phone to make it snow. Each shake reveals the next part of the letter and lights one more bulb on the string between the two homes: a nipa hut in Manila and a villa in Auckland.

Open `index.html`, or the GitHub Pages link once Pages is on.

## Changing the letter

Open `index.html` and find the block that starts with `EDIT YOUR LETTER HERE` near the bottom. Change the text there and save. You don't need to rebuild anything for text changes.

If you also edit the 3D scene, edit `source/template.html` the same way so the next rebuild keeps your text.

Preview tricks for the link:
- `?now=2026-12-24T13:00:00Z` shows the globe as if it were that moment
- `?quality=low` / `medium` / `high` forces a quality level

## Rebuilding the 3D scene

The scene lives in `source/` (`globe.js` builds the snow globe, `main.js` runs the letter, `template.html` is the page). To rebuild `index.html` after changing them:

```
cd source
npm install
npm run build
```

## Credits

- 3D engine: [three.js](https://threejs.org) (MIT)
- Christmas room HDRI and photo textures: [Poly Haven](https://polyhaven.com) (CC0): Christmas Photo Studio 01, Dark Wood, Lacquered Cherry Wood, Snow 02, Thatch Roof Angled, Bamboo Wall, White Planks Clean, Box Profile Metal Sheet, Bark Brown 02
- Music box melody: "Silent Night" (public domain)
