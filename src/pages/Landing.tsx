import { ArrowRight, Bike, Brain, CalendarCheck, CloudSun, House, Leaf, MapPin, MessageCircle, Sparkles, Users, Wind } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CategoryBadge, ReadingMeta, Skeleton } from '../components/common';
import { Logo } from '../components/layout/AppLayout';
import { Button } from '../components/ui/button';
import { useApp } from '../context/AppContext';
import { CITIES } from '../data/cities';
import { getSnapshot } from '../services/airQuality';
import { sampleSnapshot } from '../services/sample';
import type { AqiReading, EnvironmentSnapshot } from '../types';
import { CATEGORIES, SCALE_MAX, STANDARD_SHORT } from '../utils/aqi/categories';

/** Add a team contact address here to show it in the footer. */
const CONTACT_EMAIL = '';

const polar = (frac: number, r: number) => {
  const a = Math.PI * (1 - frac);
  return [110 + r * Math.cos(a), 108 - r * Math.sin(a)] as const;
};
const arc = (from: number, to: number, r = 84) => {
  const [x1, y1] = polar(from, r);
  const [x2, y2] = polar(to, r);
  return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`;
};

function HeroGauge({ reading }: { reading: AqiReading }) {
  const max = SCALE_MAX[reading.standard];
  const aqi = reading.aqi ?? 0;
  const cats = CATEGORIES[reading.standard];
  const frac = Math.min(1, aqi / max);
  const [mx, my] = polar(frac, 84);
  return (
    <svg
      viewBox="0 0 220 124"
      className="w-full max-w-[16.5rem] drop-shadow-[0_4px_18px_rgba(0,0,0,0.45)] sm:max-w-[20rem]"
      role="img"
      aria-label={`${STANDARD_SHORT[reading.standard]} ${aqi}, ${reading.category?.label}, on a scale of 0 to ${max}`}
    >
      <defs>
        <filter id="aqi-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Subtle decorative leaves flanking the arc */}
      <g fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.4" strokeLinecap="round">
        <path d="M 28 84 Q 14 70 12 52 Q 26 60 28 84 Z" fill="rgba(52, 211, 153, 0.35)" />
        <path d="M 192 84 Q 206 70 208 52 Q 194 60 192 84 Z" fill="rgba(52, 211, 153, 0.35)" />
      </g>

      {/* Segmented AQI arc */}
      {cats.map((c) => {
        const a = Math.min(1, Math.max(0, c.min - 1) / max);
        const b = Math.min(1, c.max / max);
        return b > a ? (
          <path
            key={c.label}
            d={arc(a + 0.008, b - 0.008)}
            stroke={c.color}
            strokeWidth={15}
            strokeLinecap="round"
            fill="none"
            opacity={c.level === reading.category?.level ? 1 : 0.72}
          />
        ) : null;
      })}

      {/* Glowing indicator dot */}
      <circle cx={mx} cy={my} r={8} fill="#ffffff" filter="url(#aqi-glow)" />
      <circle cx={mx} cy={my} r={5} fill="#5eead4" />

      {/* Center AQI readout */}
      <text
        x="110"
        y="92"
        textAnchor="middle"
        fontSize="46"
        fontWeight="800"
        fill="#ffffff"
        style={{ letterSpacing: '-0.02em' }}
      >
        {reading.aqi ?? '—'}
      </text>
      <text x="110" y="112" textAnchor="middle" fontSize="13" fontWeight="600" fill="rgba(255,255,255,0.88)">
        AQI · {STANDARD_SHORT[reading.standard]}
      </text>
    </svg>
  );
}

function LivePreview() {
  const [snapshot, setSnapshot] = useState<EnvironmentSnapshot | null>(null);
  useEffect(() => {
    let live = true;
    const fallback = () => live && setSnapshot(sampleSnapshot('cpcb'));
    getSnapshot(CITIES[0]!, 'cpcb').then((s) => { if (!live) return; if (s.reading) setSnapshot(s); else fallback(); }).catch(fallback);
    return () => { live = false; };
  }, []);
  if (!snapshot?.reading) return <Skeleton className="h-80 w-full bg-white/15" />;
  const r = snapshot.reading;
  return (
    <div className="relative flex flex-col items-center gap-3 rounded-3xl border border-white/25 bg-ink/80 p-5 text-center text-white shadow-2xl backdrop-blur-md sm:p-6">
      <p className="self-start text-sm font-semibold text-white">
        <MapPin className="mr-1 inline size-4 text-emerald-300" aria-hidden />
        New Delhi {r.illustrative ? '· sample preview' : '· live preview'}
      </p>
      {r.illustrative && (
        <p className="w-full rounded-xl border border-amber-300/40 bg-amber-400/20 px-3 py-1.5 text-xs font-semibold text-amber-100">
          Illustrative, not live
        </p>
      )}
      <HeroGauge reading={r} />
      {r.category && <CategoryBadge category={r.category} className="shadow-md" />}
      <p className="text-sm text-white/95">{r.category?.meaning}</p>
      <ReadingMeta
        reading={r}
        timeZone="Asia/Kolkata"
        units="index points"
        className="justify-center text-white/90 [&>span:first-child]:bg-white/20 [&>span:first-child]:text-white [&_span]:text-white/90"
      />
    </div>
  );
}

const FEATURES = [
  [Wind, 'Clear air readings', 'AQI, pollutants and weather with the source, time and standard on every number.'],
  [Sparkles, 'Advice with reasons', 'What today means for your run, commute or school day, and why.'],
  [MessageCircle, 'Ask in English or Hindi', 'A chat assistant that checks current data before it answers.'],
  [House, 'Indoor Air Optimizer', 'A home plan for ventilation, kitchen smoke, dust and humidity.'],
  [CalendarCheck, 'Daily Planner', 'Trips and habits that adapt to the hourly forecast.'],
  [Users, 'Family Protection', 'Profiles, checklists and a smog mode for the people you care about.'],
] as const;

const STEPS = [
  [MapPin, 'Location', 'Share your position or search for a city.'],
  [CloudSun, 'Environmental data', 'Station readings where available, modelled estimates otherwise, always labelled.'],
  [Brain, 'AI analysis', 'Rules classify severity first; AI explains it using only validated numbers.'],
  [Bike, 'Personalised actions', 'Practical steps for you and your family, each with a reason.'],
] as const;

export default function Landing() {
  const { setDemo } = useApp();
  const navigate = useNavigate();
  useEffect(() => { document.title = 'NIRMAL — Breathe Better. Live Smarter.'; }, []);

  return (
    <div className="bg-bg">
      <a href="#main" className="skip-link">Skip to content</a>

      <header className="fixed inset-x-0 top-0 z-[900] px-3 pt-3 sm:px-6 sm:pt-4">
        <nav
          aria-label="Main"
          className="mx-auto flex max-w-5xl items-center gap-4 rounded-full border border-white/25 bg-ink/45 px-4 py-2 text-white shadow-xl backdrop-blur-lg sm:px-6 sm:py-2.5"
        >
          <Logo className="text-white" />
          <div className="ml-auto hidden gap-6 text-sm font-medium text-white/90 md:flex">
            <a href="#features" className="transition-colors hover:text-white">Features</a>
            <a href="#how" className="transition-colors hover:text-white">How it works</a>
            <a href="#impact" className="transition-colors hover:text-white">Impact</a>
          </div>
          <Button asChild size="sm" className="rounded-full max-md:ml-auto">
            <Link to="/app">Check AQI</Link>
          </Button>
        </nav>
      </header>

      {/* ── Video Hero ── */}
      <div className="relative overflow-hidden bg-ink">
        <video
          autoPlay
          loop
          muted
          playsInline
          preload="metadata"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          aria-hidden="true"
        >
          <source src="/clean-air.mp4" type="video/mp4" />
        </video>
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/65 via-black/45 to-black/75"
          aria-hidden="true"
        />

        <section className="relative z-10 mx-auto grid max-w-6xl items-center gap-6 px-4 pb-10 pt-24 text-white sm:gap-10 sm:pb-16 sm:pt-28 md:grid-cols-[1.2fr_1fr] md:pb-24 md:pt-32">
          <div>
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm sm:text-sm">
              <Leaf className="size-4" aria-hidden />Urban air companion for India
            </p>
            <h1 className="text-3xl font-bold leading-tight text-white drop-shadow-sm sm:text-5xl md:text-6xl">
              Breathe Better.<br />Live Smarter.
            </h1>
            <p className="mt-3 max-w-lg text-base text-white/90 sm:mt-4 sm:text-lg">
              Understand your air. Protect your family. Make healthier everyday choices.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/app">Check AQI<ArrowRight /></Link>
              </Button>
            </div>
            <button
              type="button"
              className="mt-4 text-sm font-medium text-white/90 underline hover:text-white"
              onClick={() => { setDemo(true); navigate('/app'); }}
            >
              Try the demo with sample data
            </button>
          </div>
          <LivePreview />
        </section>
      </div>

      <main id="main">
        <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12">
          <h2 className="text-center text-3xl">From a number to a decision</h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(([Icon, title, text]) => (
              <li key={title} className="rounded-card border border-line bg-surface p-5 shadow-card">
                <span className="grid size-11 place-items-center rounded-2xl bg-mint text-primary-dark"><Icon className="size-5" aria-hidden /></span>
                <h3 className="mt-4 text-lg">{title}</h3><p className="mt-1 text-sm text-muted">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="how" className="scroll-mt-20 bg-sky py-14">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-center text-3xl">How it works</h2>
            <ol className="mt-8 grid gap-4 md:grid-cols-4">
              {STEPS.map(([Icon, title, text], i) => (
                <li key={title} className="rounded-card bg-surface p-5 shadow-card">
                  <p className="flex items-center gap-2 text-primary"><Icon className="size-5" aria-hidden /><span className="text-sm font-semibold">Step {i + 1}</span></p>
                  <h3 className="mt-2">{title}</h3><p className="mt-1 text-sm text-muted">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="impact" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-10 sm:py-14">
          <div className="rounded-card bg-mint p-5 sm:p-8 md:p-12">
            <h2 className="text-3xl">Small choices, honestly counted</h2>
            <p className="mt-3 max-w-2xl">Log walks, cycle rides, public transport and shared trips. NIRMAL estimates the CO₂ you avoided and shows the distance, mode and emission factor behind every figure. It never claims that one person’s actions cleaned a city’s air.</p>
            <Button asChild className="mt-5"><Link to="/app/impact">Track my impact<ArrowRight /></Link></Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm md:grid-cols-4">
          <section id="about"><h2 className="mb-2 text-sm">About</h2><p className="text-muted">NIRMAL turns air quality data into practical, explained actions. General guidance, not medical advice.</p></section>
          <section id="sources"><h2 className="mb-2 text-sm">Data sources</h2>
            <ul className="space-y-1 text-muted">
              <li><a className="underline" href="https://www.data.gov.in/resource/real-time-air-quality-index-various-locations" target="_blank" rel="noreferrer">CPCB via data.gov.in</a></li>
              <li><a className="underline" href="https://openaq.org/" target="_blank" rel="noreferrer">OpenAQ</a></li>
              <li><a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo.com</a> (CC BY 4.0)</li>
              <li>Copernicus Atmosphere Monitoring Service (modelled air quality)</li>
              <li>© <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors</li>
            </ul>
          </section>
          <section id="privacy"><h2 className="mb-2 text-sm">Privacy</h2><p className="text-muted">Your preferences and trip logs stay in your browser. Location is rounded to about 1 km. AI requests exclude your name and coordinates.</p></section>
          <section id="contact"><h2 className="mb-2 text-sm">Contact</h2><p className="text-muted">{CONTACT_EMAIL ? <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> : 'Contact details will be added by the project team.'}</p></section>
        </div>
      </footer>
    </div>
  );
}
