import { useState } from 'react';
import { BackToTop } from './components/BackToTop';
import { Edges } from './components/Edges';
import { useLoader, type Settled } from './lib/loader';
import { Contact } from './sections/Contact';
import { Kings } from './sections/Kings';
import { Projects } from './sections/Projects';
import { Stage } from './sections/Stage';
import { Work } from './sections/Work';

export function App() {
  const [pitch, setPitch] = useState<Settled>();
  const [clients, setClients] = useState<Settled>();
  const open = useLoader(pitch, clients);
  return (
    <>
      <a className="skip" href="#work">
        Skip to work
      </a>
      <main>
        <Stage open={open} onSettled={setPitch} />
        <Work go={!!pitch} onSettled={setClients} />
        <Projects />
        <Kings />
      </main>
      <Contact />
      <BackToTop />
      <Edges open={open} />
    </>
  );
}
