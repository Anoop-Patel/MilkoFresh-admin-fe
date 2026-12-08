import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Milk } from 'lucide-react';
import { authApi } from '../api';
import { USE_MOCK } from '../api/config';
import { Button, Card, ErrorBox, Field, Input } from '../components/ui';
import { queueBriefing } from '../components/LoginBriefing';

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState(USE_MOCK ? 'admin@milkofresh.test' : '');
  const [password, setPassword] = useState(USE_MOCK ? 'admin123' : '');
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await authApi.login({ email: email.trim(), password });
      queueBriefing();
      navigate('/', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-slate-50 bg-[radial-gradient(circle_at_20%_20%,var(--color-brand-100),transparent_40%),radial-gradient(circle_at_80%_80%,#d1fae5,transparent_35%)] p-4">
      <Card className="w-full max-w-sm p-8 shadow-xl">
        <div className="mb-6 flex flex-col items-center gap-2">
          <div className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md">
            <Milk className="size-6" />
          </div>
          <h1 className="text-xl font-semibold">MilkoFresh Admin</h1>
          <p className="text-sm text-slate-500">Sign in to run daily operations</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email">
            <Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Password">
            <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {error != null && <ErrorBox error={error} />}
          <Button type="submit" loading={loading} className="w-full">Sign in</Button>
        </form>
      </Card>
    </div>
  );
}
