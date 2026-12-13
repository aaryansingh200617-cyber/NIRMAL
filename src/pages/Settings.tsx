import { Download, Smartphone, Trash2 } from 'lucide-react';
import { PageHeader } from '../components/common';
import { LocationPicker } from '../components/common/Location';
import { AlertFields, ProfileFields, StandardField } from '../components/common/ProfileFields';
import { Button } from '../components/ui/button';
import { Card, CardTitle } from '../components/ui/card';
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '../components/ui/dialog';
import { Switch } from '../components/ui/form';
import { useApp } from '../context/AppContext';
import { useEnvironment } from '../context/EnvironmentContext';
import { aiConfigured } from '../services/gemini';
import { useInstallPrompt } from '../utils/pwa';
import { isMotionReduced, useOsReducedMotion } from '../utils/motion';

export default function Settings() {
  const { prefs, setPrefs, demo, setDemo, data, resetData } = useApp();
  const { location, setLocation } = useEnvironment();
  const { canInstall, isIos, install } = useInstallPrompt();
  const osReduced = useOsReducedMotion();

  function exportData() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nirmal-my-data.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <PageHeader title="Settings" subtitle="Changes are saved automatically." />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card><CardTitle>Your profile</CardTitle><ProfileFields /></Card>
        <div className="space-y-4">
          <Card>
            <CardTitle>Display and accessibility</CardTitle>
            <div className="space-y-4">
              <Switch label="Accessibility mode" hint="Larger text and stronger contrast." checked={prefs.largeText} onChange={(largeText) => setPrefs({ largeText })} />
              <Switch
                label="Reduce motion"
                hint="Disables animations and skeleton shimmer. Follows your device setting by default."
                checked={isMotionReduced(prefs.reduceMotion, osReduced)}
                onChange={(reduceMotion) => setPrefs({ reduceMotion })}
              />
              <StandardField />
            </div>
          </Card>
          <Card><CardTitle>Alerts</CardTitle><AlertFields /></Card>
          <Card>
            <CardTitle>Demo mode</CardTitle>
            <Switch label="Use sample data" hint="Illustrative, not live. Your own data is kept separately." checked={demo} onChange={setDemo} />
          </Card>
          {(canInstall || isIos) && (
            <Card>
              <CardTitle icon={<Smartphone />}>Install app</CardTitle>
              {canInstall ? (
                <div className="space-y-2 text-sm">
                  <p className="text-muted">Install NIRMAL on your device for quick access and offline shell support.</p>
                  <Button onClick={() => void install()}>
                    <Smartphone className="size-4" aria-hidden />
                    Install app
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  On iPhone or iPad, tap the <strong>Share</strong> button in Safari and choose <strong>Add to Home Screen</strong>.
                </p>
              )}
            </Card>
          )}
        </div>
        <Card><CardTitle>Location</CardTitle><p className="mb-3 text-sm">Current: <strong>{location ? `${location.name}${location.region ? `, ${location.region}` : ''}` : 'not set'}</strong></p><LocationPicker onSelect={setLocation} /></Card>
        <Card>
          <CardTitle>Your data</CardTitle>
          <p className="mb-3 text-sm text-muted">AI requests contain the place name, readings, weather, your activity, audience and chosen sensitivities, and in chat your messages. Do not type private information into the chat.{!aiConfigured && ' AI is currently not configured, so nothing is sent to it.'}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportData}><Download />Export my data</Button>
            <Dialog>
              <DialogTrigger asChild><Button variant="danger"><Trash2 />Delete my data</Button></DialogTrigger>
              <DialogContent title="Delete your data?" description="This removes preferences, family profiles, chat, alerts and trip logs from this browser. It cannot be undone.">
                <div className="flex gap-2"><DialogClose asChild><Button variant="danger" onClick={resetData}>Delete</Button></DialogClose><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose></div>
              </DialogContent>
            </Dialog>
          </div>
        </Card>
      </div>
    </>
  );
}
