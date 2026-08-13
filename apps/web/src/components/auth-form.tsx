'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSignInEmailPassword, useSignUpEmailPassword } from '@nhost/react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter();
  const { push } = useToast();
  const [email, setEmail] = useState(
    mode === 'login' ? 'owner-a@demo.local' : ''
  );
  const [password, setPassword] = useState(mode === 'login' ? 'ChangeMe123!' : '');
  const {
    signInEmailPassword,
    isLoading: signingIn,
    error: signInError,
  } = useSignInEmailPassword();
  const {
    signUpEmailPassword,
    isLoading: signingUp,
    error: signUpError,
  } = useSignUpEmailPassword();

  const loading = signingIn || signingUp;
  const error = signInError || signUpError;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'login') {
      const result = await signInEmailPassword(email, password);
      if (result.isError) {
        push(result.error?.message || 'Login failed', 'error');
        return;
      }
      push('Signed in', 'success');
      router.push('/dashboard');
      return;
    }

    const result = await signUpEmailPassword(email, password);
    if (result.isError) {
      push(result.error?.message || 'Signup failed', 'error');
      return;
    }
    push('Account created. You can sign in.', 'success');
    router.push('/dashboard');
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
          autoComplete="email"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
        <input
          type="password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        />
      </div>
      {error && (
        <p className="text-sm text-rose-700" role="alert">
          {error.message}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
      </Button>
      <p className="text-sm text-slate-600 text-center">
        {mode === 'login' ? (
          <>
            No account?{' '}
            <Link href="/signup" className="text-teal-700 hover:underline">
              Sign up
            </Link>
          </>
        ) : (
          <>
            Already have an account?{' '}
            <Link href="/login" className="text-teal-700 hover:underline">
              Sign in
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
