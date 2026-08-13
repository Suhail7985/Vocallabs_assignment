'use client';

import { AuthForm } from '@/components/auth-form';

export default function SignupPage() {
  return (
    <div className="min-h-screen grid place-items-center p-6">
      <div className="w-full max-w-md panel p-8">
        <h1 className="font-display text-2xl font-semibold text-slate-900 mb-1">
          Create account
        </h1>
        <p className="text-sm text-slate-600 mb-6">
          Join VocallabsFlow with Nhost Auth.
        </p>
        <AuthForm mode="signup" />
      </div>
    </div>
  );
}
