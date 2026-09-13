import { useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import { ROLE_LABELS } from '../config/nav.jsx';
import Card, { CardBody, CardHeader } from '../components/ui/Card';
import PageHeader from '../components/ui/PageHeader';

export default function ProfilePage() {
  const user = useAuthStore((s) => s.user);

  if (!user) return null;

  const initials = `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}`.toUpperCase();

  return (
    <div>
      <PageHeader title="Profile" subtitle="Your account details and roles." />

      <div className="grid max-w-3xl gap-4 md:grid-cols-3">
        <Card>
          <CardBody className="flex flex-col items-center text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-indigo-600 text-xl font-bold text-white">
              {initials || '?'}
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-900">
              {user.firstName} {user.lastName}
            </p>
            <p className="text-xs text-slate-500">{user.email}</p>
          </CardBody>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader title="Account details" />
          <CardBody>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <ProfileRow label="First name" value={user.firstName} />
              <ProfileRow label="Last name" value={user.lastName} />
              <ProfileRow label="Email" value={user.email} />
              <ProfileRow
                label="Status"
                value={
                  <span className="inline-flex items-center gap-1">
                    <span
                      className={`h-2 w-2 rounded-full ${user.isActive ? 'bg-emerald-500' : 'bg-red-500'}`}
                    />
                    {user.isActive ? 'Active' : 'Inactive'}
                  </span>
                }
              />
              <div className="sm:col-span-2">
                <dt className="mb-1 text-xs font-medium text-slate-500">Roles</dt>
                <dd className="flex flex-wrap gap-2">
                  {(user.roles || []).map((role) => (
                    <span
                      key={role}
                      className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700"
                    >
                      {ROLE_LABELS[role] || role}
                    </span>
                  ))}
                </dd>
              </div>
            </dl>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function ProfileRow({ label, value }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="text-sm text-slate-800">{value || '—'}</dd>
    </div>
  );
}