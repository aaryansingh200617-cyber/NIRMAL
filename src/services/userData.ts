/** Local persistence plus Supabase sync for signed-in users. */
import type { ActivityLog, AlertItem, ChatMessage, FamilyMember, IndoorAnswers, Preferences, Trip } from '../types';
import { supabase } from './supabase';

export interface UserData {
  preferences: Preferences;
  family: FamilyMember[];
  chat: ChatMessage[];
  alerts: AlertItem[];
  activities: ActivityLog[];
  indoor: IndoorAnswers | null;
  trips: Trip[];
  checklist: Record<string, string[]>;
  smogMode: boolean;
}

export const defaultPreferences = (): Preferences => ({
  displayName: '', audience: 'adult', activity: 'general', sensitivities: [], language: 'en', standard: null,
  largeText: false, reduceMotion: null, alertsEnabled: false, alertThreshold: 201, location: null, comparePlaces: [], onboarded: false,
});
export const emptyData = (): UserData => ({
  preferences: defaultPreferences(), family: [], chat: [], alerts: [], activities: [], indoor: null, trips: [], checklist: {}, smogMode: false,
});

const key = (ns: string) => `bw:v1:${ns}`;
export function loadLocal(ns: string): UserData | null {
  try {
    const raw = localStorage.getItem(key(ns));
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<UserData>;
    return { ...emptyData(), ...d, preferences: { ...defaultPreferences(), ...d.preferences } };
  } catch {
    return null;
  }
}
export function saveLocal(ns: string, data: UserData) {
  try { localStorage.setItem(key(ns), JSON.stringify(data)); } catch { /* private mode or quota */ }
}
export function removeLocal(ns: string) {
  try { localStorage.removeItem(key(ns)); } catch { /* ignore */ }
}

/* ---------------------------------------------------------------- remote -- */
type Row = Record<string, unknown> & { id: string };
const LISTS = {
  family: {
    table: 'family_members',
    to: (m: FamilyMember) => ({ id: m.id, data: m }),
    from: (r: Record<string, any>) => r.data as FamilyMember,
  },
  chat: {
    table: 'chat_messages',
    to: (m: ChatMessage) => ({ id: m.id, role: m.role, content: m.content.slice(0, 8000), created_at: m.createdAt, meta: { mode: m.mode, followUps: m.followUps, context: m.context } }),
    from: (r: Record<string, any>): ChatMessage => ({ id: r.id, role: r.role, content: r.content, createdAt: r.created_at, ...r.meta }),
  },
  alerts: {
    table: 'alerts',
    to: (a: AlertItem) => ({ id: a.id, title: a.title, body: a.body, read: a.read, created_at: a.createdAt }),
    from: (r: Record<string, any>): AlertItem => ({ id: r.id, title: r.title, body: r.body, read: r.read, createdAt: r.created_at }),
  },
  activities: {
    table: 'activity_logs',
    to: (a: ActivityLog) => ({ id: a.id, log_date: a.date, mode: a.mode, baseline: a.baseline, distance_km: a.distanceKm, occupancy: a.occupancy }),
    from: (r: Record<string, any>): ActivityLog => ({ id: r.id, date: r.log_date, mode: r.mode, baseline: r.baseline, distanceKm: Number(r.distance_km), occupancy: r.occupancy }),
  },
} as const;
type ListKey = keyof typeof LISTS;
const LIST_KEYS = Object.keys(LISTS) as ListKey[];

const check = <T extends { error: { message: string } | null }>(r: T) => {
  if (r.error) throw new Error(r.error.message);
  return r;
};

/** null when the account has no saved data yet. */
export async function loadRemote(userId: string): Promise<UserData | null> {
  if (!supabase) return null;
  const prefs = check(await supabase.from('preferences').select('data').eq('user_id', userId).maybeSingle());
  const data = emptyData();
  for (const k of LIST_KEYS) {
    const order = k === 'family' || k === 'chat' || k === 'alerts' || k === 'activities';
    let q = supabase.from(LISTS[k].table).select('*');
    if (order) q = q.order('created_at', { ascending: false }).limit(200);
    const r = check(await q);
    (data as any)[k] = (r.data ?? []).map(LISTS[k].from as (x: Record<string, any>) => unknown).reverse();
  }
  if (!prefs.data) return null;
  const blob = prefs.data.data as Partial<UserData>;
  return {
    ...data,
    preferences: { ...defaultPreferences(), ...blob.preferences },
    indoor: blob.indoor ?? null, trips: blob.trips ?? [], checklist: blob.checklist ?? {}, smogMode: blob.smogMode ?? false,
  };
}

/** Writes only what changed since `prev` (null = everything). */
export async function pushRemote(userId: string, next: UserData, prev: UserData | null) {
  if (!supabase) return;
  const blob = (d: UserData) => ({ preferences: d.preferences, indoor: d.indoor, trips: d.trips, checklist: d.checklist, smogMode: d.smogMode });
  if (!prev || JSON.stringify(blob(prev)) !== JSON.stringify(blob(next)))
    check(await supabase.from('preferences').upsert({ user_id: userId, data: blob(next), updated_at: new Date().toISOString() }));
  for (const k of LIST_KEYS) {
    const { table, to } = LISTS[k];
    const before = new Map((prev?.[k] ?? []).map((x) => [x.id, JSON.stringify(x)]));
    const changed = (next[k] as { id: string }[]).filter((x) => before.get(x.id) !== JSON.stringify(x));
    const ids = new Set(next[k].map((x) => x.id));
    const removed = [...before.keys()].filter((id) => !ids.has(id));
    if (changed.length)
      check(await supabase.from(table).upsert(changed.map((x) => ({ ...(to as (v: unknown) => Row)(x), user_id: userId }))));
    if (removed.length) check(await supabase.from(table).delete().in('id', removed));
  }
}
