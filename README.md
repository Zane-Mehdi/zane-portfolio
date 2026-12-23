# zanemehdi.com

My portfolio. The page opens on a flick-football table you can play, and the players line up as my tech stack when you scroll.

## Run it

```bash
npm install
npm run dev
npm run build
npm run lint
```

## Where things are

| Path | What it holds |
| --- | --- |
| `src/content.ts`, `src/clubs.ts` | Skills, work chapters and links, and the clubs in Higher or Lower. |
| `src/scene/` | The 3D pitch and stadium, the phone and laptop with a world for each client, and the penalty, in plain three.js. |
| `src/sections/` | One file per section of the page. |
| `src/components/` | The playable pieces: Higher or Lower, Pacman and penalties. |
| `src/lib/` | Hooks, and the Q-learning agent behind Pacman. |
| `public/` | CV, images and icons. |
| `.claude/agents/` | Briefs for the inspiration, designer and architect reviewers used to build the site. |

Visitors whose device asks for reduced motion get still pages and a button in the hero to turn animations on.

Built with React, TypeScript, three.js and Vite. Hosted on Netlify.
