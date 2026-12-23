import { useCallback, useState } from 'react';
import { BackToTop } from './components/BackToTop';
import { Contact } from './sections/Contact';
import { Kings } from './sections/Kings';
import { Projects } from './sections/Projects';
import { Stage } from './sections/Stage';
import { Work } from './sections/Work';

export function App() {
  const [settled, setSettled] = useState(false);
  const onSettled = useCallback(() => setSettled(true), []);
  return (
    <>
      <a className="skip" href="#work">
        Skip to work
      </a>
      <main>
        <Stage onSettled={onSettled} />
        <Work go={settled} />
        <Projects />
        <Kings />
      </main>
      <Contact />
      <BackToTop />
    </>
  );
}
