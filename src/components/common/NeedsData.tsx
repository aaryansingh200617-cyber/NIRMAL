import type { ReactNode } from 'react';
import { useEnvironment } from '../../context/EnvironmentContext';
import type { EnvironmentSnapshot } from '../../types';
import { Card, CardTitle } from '../ui/card';
import { LoadingCards, NoData, Notice } from '.';
import { LocationPicker } from './Location';

/** Handles the no-location, loading and no-data states for data pages. */
export function NeedsData({ children }: { children: (s: EnvironmentSnapshot) => ReactNode }) {
  const { location, setLocation, snapshot, loading, notice, refresh } = useEnvironment();
  if (!location)
    return (
      <Card className="mx-auto max-w-xl">
        <CardTitle>Choose your location</CardTitle>
        <LocationPicker onSelect={setLocation} />
      </Card>
    );
  if (!snapshot) return loading ? <LoadingCards /> : <NoData snapshot={null} notice={notice} onRetry={refresh} />;
  if (!snapshot.reading) return <NoData snapshot={snapshot} notice={notice} onRetry={refresh} />;
  return (
    <div className="space-y-4">
      {notice && <Notice tone="warning">{notice}</Notice>}
      {snapshot.errors.length > 0 && <Notice tone="warning">Some data could not be loaded. {snapshot.errors.join(' ')}</Notice>}
      {children(snapshot)}
    </div>
  );
}
