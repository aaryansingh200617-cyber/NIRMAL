import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LocationPicker } from '../components/common/Location';
import { AlertFields, ProfileFields } from '../components/common/ProfileFields';
import { Logo } from '../components/layout/AppLayout';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Switch } from '../components/ui/form';
import { useApp } from '../context/AppContext';
import { useEnvironment } from '../context/EnvironmentContext';

const STEPS = ['About you', 'Your location', 'Preferences'];

export default function Onboarding() {
  const { prefs, setPrefs } = useApp();
  const { location, setLocation } = useEnvironment();
  const [step, setStep] = useState(0);
  const navigate = useNavigate();
  const finish = () => { setPrefs({ onboarded: true }); navigate('/app'); };
  return (
    <main className="mx-auto max-w-lg p-4 py-8">
      <Logo />
      <Card className="mt-6">
        <p className="text-sm text-muted" aria-live="polite">Step {step + 1} of {STEPS.length}</p>
        <progress className="mb-4 mt-1 h-1.5 w-full accent-primary" value={step + 1} max={STEPS.length} aria-label="Onboarding progress" />
        <h1 className="mb-4 text-xl">{STEPS[step]}</h1>
        {step === 0 && <ProfileFields />}
        {step === 1 && (
          <div className="space-y-4">
            {location && <p className="rounded-2xl bg-sky p-3 text-sm" role="status"><Check className="mr-1 inline size-4" aria-hidden />Selected: <strong>{location.name}</strong></p>}
            <LocationPicker onSelect={setLocation} />
          </div>
        )}
        {step === 2 && (
          <div className="space-y-5">
            <Switch label="Accessibility mode" hint="Larger text and stronger contrast." checked={prefs.largeText} onChange={(largeText) => setPrefs({ largeText })} />
            <AlertFields />
          </div>
        )}
        <div className="mt-6 flex items-center justify-between gap-2">
          {step > 0 ? <Button variant="ghost" onClick={() => setStep(step - 1)}><ArrowLeft />Back</Button> : <Button variant="ghost" onClick={finish}>Skip setup</Button>}
          {step < STEPS.length - 1 ? <Button onClick={() => setStep(step + 1)}>Next<ArrowRight /></Button> : <Button onClick={finish}>Go to my dashboard<Check /></Button>}
        </div>
      </Card>
    </main>
  );
}
