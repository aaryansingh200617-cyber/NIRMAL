import { Loader2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Notice } from '../components/common';
import { Logo } from '../components/layout/AppLayout';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Field, Input } from '../components/ui/form';
import { useApp } from '../context/AppContext';
import { supabase } from '../services/supabase';

export default function Auth({ mode }: { mode: 'login' | 'signup' }) {
  const { signIn, signUp, user, prefs, syncing, setDemo } = useApp();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const signup = mode === 'signup';

  useEffect(() => {
    if (user && !syncing) navigate(prefs.onboarded ? '/app' : '/onboarding', { replace: true });
  }, [user, syncing]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (signup) { if ((await signUp(form.email, form.password, form.name.trim())) === 'confirm-email') setSent(true); }
      else await signIn(form.email, form.password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-md p-4 py-10">
      <Logo />
      <Card className="mt-6">
        <h1 className="mb-1 text-xl">{signup ? 'Create your account' : 'Welcome back'}</h1>
        <p className="mb-4 text-sm text-muted">An account keeps your preferences, family profiles and chat across devices.</p>
        {!supabase ? (
          <Notice>Accounts are not set up on this copy of BreatheWise. Add your Supabase URL and anon key to <code>.env</code> (see README). You can use every other feature as a guest.</Notice>
        ) : sent ? (
          <Notice>Check <strong>{form.email}</strong> for a confirmation link, then sign in.</Notice>
        ) : (
          <form className="space-y-3" onSubmit={submit}>
            {signup && <Field label="Name">{(id) => <Input id={id} autoComplete="name" maxLength={40} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}</Field>}
            <Field label="Email">{(id) => <Input id={id} type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />}</Field>
            <Field label="Password" hint={signup ? 'At least 8 characters.' : undefined}>{(id) => <Input id={id} type="password" required minLength={signup ? 8 : 1} autoComplete={signup ? 'new-password' : 'current-password'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />}</Field>
            {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
            <Button type="submit" className="w-full" disabled={busy}>{busy && <Loader2 className="animate-spin" />}{signup ? 'Sign up' : 'Sign in'}</Button>
          </form>
        )}
        <div className="mt-4 space-y-2 text-center text-sm">
          <p>{signup ? <>Already registered? <Link className="font-medium text-primary-dark underline" to="/login">Sign in</Link></> : <>New here? <Link className="font-medium text-primary-dark underline" to="/signup">Create an account</Link></>}</p>
          <Button variant="outline" className="w-full" onClick={() => { setDemo(false); navigate(prefs.onboarded ? '/app' : '/onboarding'); }}>Continue as guest</Button>
        </div>
      </Card>
    </main>
  );
}
