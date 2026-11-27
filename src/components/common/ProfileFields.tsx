import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ACTIVITIES, AUDIENCES, SENSITIVITIES, toggle } from '../../data/options';
import { LANGUAGES } from '../../i18n';
import { notificationSupport, requestNotificationPermission } from '../../services/notifications';
import type { AqiStandard, Language } from '../../types';
import { CATEGORIES } from '../../utils/aqi/categories';
import { useEnvironment } from '../../context/EnvironmentContext';
import { Chips, Field, Input, Select, Switch } from '../ui/form';

export function ProfileFields() {
  const { prefs, setPrefs } = useApp();
  return (
    <div className="space-y-4">
      <Field label="Display name (optional)">{(id) => <Input id={id} maxLength={40} value={prefs.displayName} onChange={(e) => setPrefs({ displayName: e.target.value })} />}</Field>
      <Field label="Which describes you best?">{(id) => <Select id={id} value={prefs.audience} onValue={(audience) => setPrefs({ audience })} options={AUDIENCES} />}</Field>
      <Field label="Main activity">{(id) => <Select id={id} value={prefs.activity} onValue={(activity) => setPrefs({ activity })} options={ACTIVITIES} />}</Field>
      <Chips legend="Sensitivities (optional)" options={SENSITIVITIES} selected={prefs.sensitivities} onToggle={(v) => setPrefs({ sensitivities: toggle(prefs.sensitivities, v) })} />
      <p className="text-xs text-muted">Used to make advice more cautious. Only the options you pick are sent to the AI, without your name.</p>
      <Field label="Language for advice and chat">{(id) => <Select<Language> id={id} value={prefs.language} onValue={(language) => setPrefs({ language })} options={LANGUAGES.map((l) => [l.code, l.label] as const)} />}</Field>
    </div>
  );
}

export function AlertFields() {
  const { prefs, setPrefs } = useApp();
  const { standard } = useEnvironment();
  const [permission, setPermission] = useState<string>(notificationSupport);
  const thresholds = CATEGORIES[standard].slice(1).map((c) => [String(c.min), `${c.label} (${c.min} and above)`] as const);
  const current = thresholds.some(([v]) => v === String(prefs.alertThreshold)) ? String(prefs.alertThreshold) : '';
  return (
    <div className="space-y-4">
      <Switch label="Air quality alerts" hint="Shown while BreatheWise is open. There are no background push notifications." checked={prefs.alertsEnabled}
        onChange={(on) => {
          setPrefs({ alertsEnabled: on });
          if (on && permission === 'default') void requestNotificationPermission().then(setPermission);
        }} />
      {prefs.alertsEnabled && (
        <>
          <Field label="Alert me from">{(id) => <Select<string> id={id} value={current} onValue={(v) => v && setPrefs({ alertThreshold: Number(v) })} options={current ? thresholds : [['', `Custom: ${prefs.alertThreshold} and above`], ...thresholds]} />}</Field>
          <p className="text-xs text-muted">
            {permission === 'granted' ? 'Browser notifications are allowed.' : permission === 'denied' ? 'Browser notifications are blocked; alerts still appear under the bell icon.' : permission === 'unsupported' ? 'This browser has no notifications; alerts appear under the bell icon.' : 'Allow browser notifications when asked, or use the bell icon.'}
          </p>
        </>
      )}
    </div>
  );
}

export function StandardField() {
  const { prefs, setPrefs } = useApp();
  const { standard } = useEnvironment();
  return (
    <Field label="AQI standard" hint={`Active now: ${standard === 'cpcb' ? 'India National AQI (CPCB)' : standard === 'us' ? 'US AQI' : 'European AQI'}. Station data from CPCB supports the India standard only.`}>
      {(id) => (
        <Select<'auto' | AqiStandard> id={id} value={prefs.standard ?? 'auto'}
          onValue={(v) => {
            const next = v === 'auto' ? null : v;
            // Category thresholds differ between standards, so reset the alert level sensibly.
            const list = CATEGORIES[next ?? (prefs.location?.countryCode && prefs.location.countryCode !== 'IN' ? 'us' : 'cpcb')];
            setPrefs({ standard: next, alertThreshold: list[3]!.min });
          }}
          options={[['auto', 'Automatic (India: CPCB, elsewhere: US)'], ['cpcb', 'India National AQI (CPCB)'], ['us', 'US AQI (EPA)'], ['eu', 'European AQI']]} />
      )}
    </Field>
  );
}
