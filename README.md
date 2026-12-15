# Sunken Galleon

A single-screen 2D puzzle adventure built with HTML5 Canvas, CSS, and vanilla JavaScript.

## Run locally

Open `index.html` in a modern browser, or use VS Code Live Server. No build step or external dependencies are required.

## Project structure

```text
.
├── assets/       # Game art, audio, and other static resources
├── css/
│   ├── style.css
│   └── styles.css
├── js/
│   └── main.js
└── index.html
```

The responsive HTML interface includes a Canvas scene, HUD, main menu, instructions, interaction message, and game-over and victory panels. The Canvas engine provides menu, playing, paused, game-over, and victory states with Play, Pause/Resume, and Restart controls. Its layered ocean background includes animated rays, bounded dust and light particles, bubble streams, drifting debris, currents, distant silhouettes, and seafloor details, surrounding a hand-drawn galleon wreck with damaged planking, upper and lower decks, stairs, puzzle areas, rigging, cabin, and marine growth. A brass-helmeted explorer with an oxygen tank moves across the decks with WASD or arrow keys, collides with deck boundaries and solid ship objects, and uses smooth idle, walking, and swimming animations with animated limbs and equipment. Nearby control panels, star-wheel and planisphere mechanisms, a locked chest, and a ship lever glow and can be inspected with E. The star-wheel and rigging-ballast planisphere each have independently rotating celestial rings, keyboard selection, and mouse drag controls; the planisphere includes zodiac markings and a rotating constellation map aligned to a fixed pole-star marker. Puzzle validation is not implemented yet. Soft shadows, wood highlights, and pulsing puzzle glows complete the underwater lighting.
