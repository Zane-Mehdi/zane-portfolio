import { HigherLower } from '../components/HigherLower';
import { PacmanLab } from '../components/PacmanLab';
import { links } from '../content';

export function Projects() {
  return (
    <section id="projects" className="projects">
      <header className="projects__head">
        <h2>Things I’ve made</h2>
        <a className="cv" href={links.cv} target="_blank" rel="noreferrer">
          <span className="cv__sheet" aria-hidden="true">
            <b>Zane Mehdi</b>
            <i />
          </span>
          <span className="cv__pocket">
            <span>
              Read my CV <small>PDF, one page</small>
            </span>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path
                d="M5 15 15 5M7 5h8v8"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </a>
      </header>

      <article className="tourbi">
        <div className="project__text">
          <h3>TourBi</h3>
          <p>
            See London by hire bike. Pick the sights you like and it plans the ride between them. Made with Flutter for
            iOS and Android.
          </p>
          <p className="project__links">
            <a className="link" href="https://youtu.be/t1VqzWKwHyQ" target="_blank" rel="noreferrer">
              Watch the TourBi video
            </a>
            <a className="link" href="https://github.com/Zane-Mehdi/tourBi" target="_blank" rel="noreferrer">
              TourBi on GitHub
            </a>
          </p>
        </div>
        <div className="tourbi__phones">
          <img
            src="/images/tourbi-explore.webp"
            alt="TourBi’s list of London sights"
            loading="lazy"
            width="620"
            height="1224"
          />
          <img
            src="/images/tourbi-route.webp"
            alt="A cycling route drawn across a map of London"
            loading="lazy"
            width="620"
            height="1224"
          />
          <img
            src="/images/tourbi-favourites.webp"
            alt="Saved places and routes"
            loading="lazy"
            width="620"
            height="1224"
          />
        </div>
      </article>

      <article className="pacman">
        <div className="project__text">
          <h3>Pacman, self-taught</h3>
          <p>
            Nobody tells this agent the rules. It starts out clueless and learns from winning and losing. I wrote it in
            Python at university, and this version learns in your browser.
          </p>
          <p className="project__links">
            <a className="link" href="https://github.com/Zane-Mehdi/pacmanAI" target="_blank" rel="noreferrer">
              Pacman agent on GitHub
            </a>
          </p>
        </div>
        <PacmanLab />
      </article>

      <article className="logger">
        <div className="logger__shots">
          <img
            src="/images/game-logger-library.webp"
            alt="A library of games sorted by status"
            loading="lazy"
            width="1200"
            height="913"
          />
          <img
            src="/images/game-logger-recommend.webp"
            alt="Six games recommended from that library"
            loading="lazy"
            width="1200"
            height="946"
          />
        </div>
        <div className="project__text">
          <h3>Game Logger</h3>
          <p>
            Every game you own, are playing or gave up on, in one place. Gemini looks at your library and suggests what
            to play next.
          </p>
          <p className="project__links">
            <a className="link" href="https://github.com/Zane-Mehdi/game-logger" target="_blank" rel="noreferrer">
              Game Logger on GitHub
            </a>
          </p>
        </div>
      </article>

      <article className="project">
        <div className="project__text project__text--row">
          <h3>Higher or Lower</h3>
          <p>A Premier League guessing game. I first built it in plain JavaScript, then rebuilt it to play here.</p>
        </div>
        <HigherLower />
      </article>
    </section>
  );
}
