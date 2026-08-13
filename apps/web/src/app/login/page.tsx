'use client';

import { AuthForm } from '@/components/auth-form';

export default function LoginPage() {
  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <section className="relative hidden lg:flex flex-col justify-between p-12 overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(145deg, #0f766e 0%, #134e4a 45%, #0f172a 100%)',
          }}
        />
        <div className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, #5eead4 0, transparent 35%), radial-gradient(circle at 80% 60%, #38bdf8 0, transparent 30%)',
          }}
        />
        <div className="relative z-10">
          <p className="font-display text-4xl font-semibold text-white tracking-tight">
            VocallabsFlow
          </p>
          <p className="mt-4 max-w-md text-teal-50/90 text-lg leading-relaxed">
            Multi-tenant AI workflows with organization isolation, approval gates,
            and live execution progress.
          </p>
        </div>
        <p className="relative z-10 text-sm text-teal-100/70">
          Nhost · Hasura · PostgreSQL · GraphQL subscriptions
        </p>
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-md panel p-8">
          <h1 className="font-display text-2xl font-semibold text-slate-900 mb-1">
            Sign in
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            Access your organization workflows securely.
          </p>
          <AuthForm mode="login" />
        </div>
      </section>
    </div>
  );
}
