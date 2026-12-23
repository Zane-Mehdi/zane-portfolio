/** The facts on the site live here. Sources: Zane, the CV and public GitHub repos. */
import barcelona from './assets/logos/barcelona.svg';
import formulaE from './assets/logos/formula-e.svg';
import premierLeague from './assets/logos/premier-league.svg';
import spurs from './assets/logos/spurs.svg';
import theHundred from './assets/logos/the-hundred.svg';

export const links = {
  email: 'zanemehdi6@gmail.com',
  linkedin: 'https://www.linkedin.com/in/zane-mehdi/',
  github: 'https://github.com/Zane-Mehdi',
  cv: '/Zane-Mehdi-CV.pdf',
};

/** The CV says September 2023. Months count from 0. */
const STARTED = { year: 2023, month: 8 };

/** Whole years in the job, so the hero never goes out of date. */
export function yearsOfExperience(now = new Date()) {
  const months = (now.getFullYear() - STARTED.year) * 12 + now.getMonth() - STARTED.month;
  return Math.floor(months / 12);
}

/** Rows run from goalkeeper to attack. Each line-up has eleven names. */
export interface Lineup {
  id: string;
  name: string;
  formation: string;
  note: string;
  rows: string[][];
}

export const lineups: Lineup[] = [
  {
    id: 'mobile',
    name: 'Mobile',
    formation: '4-3-3',
    note: 'React Native apps for iOS and Android.',
    rows: [
      ['Git'],
      ['Jest', 'Maestro', 'Expo EAS', 'CI/CD'],
      ['TypeScript', 'Agentic coding', 'JavaScript'],
      ['Kotlin', 'React Native', 'Expo'],
    ],
  },
  {
    id: 'web',
    name: 'Web',
    formation: '3-4-3',
    note: 'React and Preact sites, with some 3D when it earns its place.',
    rows: [
      ['Git'],
      ['Jest', 'CI/CD', 'Node.js'],
      ['HTML/CSS', 'Agentic coding', 'TypeScript', 'JavaScript'],
      ['Preact', 'React', 'Three.js'],
    ],
  },
  {
    id: 'backend',
    name: 'Backend',
    formation: '4-4-2',
    note: 'Java and Spring Boot services behind the apps.',
    rows: [
      ['Git'],
      ['Docker', 'CI/CD', 'ArgoCD', 'SQL'],
      ['Python', 'Agentic coding', 'Node.js', 'Kotlin'],
      ['Java', 'Spring Boot'],
    ],
  },
];

export interface Chapter {
  id: string;
  logo: string;
  title: string;
  kind: string;
  body: string;
  /** Left out for past clients. */
  links?: { label: string; href: string }[];
}

/** One scene each in 3D, in this order. `id` picks the colours in work.css. */
export const chapters: Chapter[] = [
  {
    id: 'spurs',
    logo: spurs,
    title: 'Tottenham Hotspur',
    kind: 'App',
    body: 'Match and fixtures screens, favourites and video playback.',
    links: [
      { label: 'App Store', href: 'https://apps.apple.com/gb/app/official-spurs-app/id1407312851' },
      { label: 'Google Play', href: 'https://play.google.com/store/apps/details?id=uk.co.spurs.official' },
      { label: 'Website', href: 'https://www.tottenhamhotspur.com/' },
    ],
  },
  {
    id: 'premier-league',
    logo: premierLeague,
    title: 'Premier League',
    kind: 'Web and app',
    body: 'New features on both, and work for the Saudi Pro League too.',
    links: [
      { label: 'Website', href: 'https://www.premierleague.com/' },
      { label: 'App Store', href: 'https://apps.apple.com/gb/app/premier-league-scores-news/id1138895159' },
      { label: 'Google Play', href: 'https://play.google.com/store/apps/details?id=com.pl.premierleague' },
    ],
  },
  {
    id: 'formula-e',
    logo: formulaE,
    title: 'Formula E',
    kind: 'Web',
    body: 'New features for the championship’s website.',
  },
  {
    id: 'the-hundred',
    logo: theHundred,
    title: 'The Hundred',
    kind: 'Web',
    body: 'New features for the tournament’s website, and wider work for the ECB.',
  },
  {
    id: 'barcelona',
    logo: barcelona,
    title: 'FC Barcelona',
    kind: 'Web and app',
    body: 'New features for the club’s website and app.',
    links: [
      { label: 'Website', href: 'https://www.fcbarcelona.com/en/' },
      { label: 'App Store', href: 'https://apps.apple.com/gb/app/fc-barcelona-official-app/id343196080' },
      { label: 'Google Play', href: 'https://play.google.com/store/apps/details?id=com.mcentric.mcclient.FCBWorld' },
    ],
  },
];
