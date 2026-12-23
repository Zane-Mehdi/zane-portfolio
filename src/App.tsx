import { BackToTop } from './components/BackToTop';
import { Contact } from './sections/Contact';
import { Kings } from './sections/Kings';
import { Projects } from './sections/Projects';
import { Stage } from './sections/Stage';
import { Work } from './sections/Work';

export function App() {
  return (
    <>
      <a className="skip" href="#work">
        Skip to work
      </a>
      <main>
        <Stage />
        <Work />
        <Projects />
        <Kings />
      </main>
      <Contact />
      <BackToTop />
    </>
  );
}
