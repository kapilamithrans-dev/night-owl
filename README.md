# Night Owl

A friendly AI buddy for students awake at 3 AM. The whole page is glowing liquid light that you can stir, tap, hold and throw.

- **The AI:** [night-owl-mood on Hugging Face](https://huggingface.co/spaces/kapilamithran/night-owl-mood) ([direct link](https://kapilamithran-night-owl-mood.static.hf.space))
- **Made with:** plain HTML, CSS and JavaScript. No build step, no API keys.

## What's inside

- Real-time WebGL fluid. Drag to stir, tap for ripples, hold and release for a burst. Each finger has its own colour.
- A headline that bends like jelly, and an owl that leans towards your touch.
- A moon you drag along an arc, from midnight to sunrise.
- Eight mood bubbles to throw and pop.
- The live AI, embedded from the Hugging Face Space.
- "Keep the owl awake", a 30-second coffee game.
- Something happens if you tap the owl five times.

Sound is off by default. The Calm button softens all movement, and turns on by itself when a device asks for reduced motion.

## Run it

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`. Any static host works.

## Change it

Everything you are likely to change is in the `SETTINGS` block at the top of `index.html`: liquid, bounce, colours, game speed, the AI link and disco mode.

| File | What it does |
|---|---|
| `index.html` | The page and its settings |
| `assets/fluid.js` | The liquid light |
| `assets/main.js` | Springs, touch, headline, owl and moon |
| `assets/sections.js` | Bubbles, live AI, game, cards and disco |
| `assets/style.css` | Colours and layout |
| `assets/fonts/` | Bricolage Grotesque and Atkinson Hyperlegible, with their licences |

## Good to know

- The first visit to the AI downloads about 75 MB. It then runs in the browser, and the Space sends what you type to no server.
- The owl is an AI toy, not a counselor or a medical tool. Its self-harm check looks for English phrases and can miss things. If you are in danger, contact someone you trust or your local emergency number.
