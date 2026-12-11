import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listOrganizations, createOrganization, updateOrganization } from './api';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Input, Select, Textarea } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';
import { ORGANIZATION_TYPES } from '../../constants';

const EMPTY_FORM = {
  name: '', legalName: '', organizationType: '', industry: '',
  city: '', country: '', phone: '', email: '', website: '',
  address: '', description: '',
};

// ─── OrgForm MUST be defined outside the page component ───────────────────────
// If defined inside, every keystroke re-renders the page → new OrgForm identity
// → React unmounts + remounts inputs → cursor/focus is lost after every character.
function OrgForm({ form, setForm, err }) {
  const f = (k) => (e) => setForm((prev) => ({ ...prev, [k]: e.target.value }));
  return (
    <>
      {err && (
        <p role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {err}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Name" required
          value={form.name}
          onChange={f('name')}
          placeholder="e.g. Ethio Telecom"
        />
        <Select label="Type" value={form.organizationType} onChange={f('organizationType')}>
          <option value="">Select type</option>
          {ORGANIZATION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </Select>
        <Input
          label="Legal name"
          value={form.legalName}
          onChange={f('legalName')}
          placeholder="Official registered name (optional)"
        />
        <Input
          label="Industry"
          value={form.industry}
          onChange={f('industry')}
          placeholder="e.g. Information Technology"
        />
        <Input
          label="City"
          value={form.city}
          onChange={f('city')}
          placeholder="e.g. Addis Ababa"
        />
        <Input
          label="Country"
          value={form.country}
          onChange={f('country')}
          placeholder="e.g. Ethiopia"
        />
        <Input
          label="Phone"
          value={form.phone}
          onChange={f('phone')}
          placeholder="+251 11 234 5678"
        />
        <Input
          label="Email"
          type="email"
          value={form.email}
          onChange={f('email')}
          placeholder="contact@organization.com"
          hint="Optional. Must not already belong to a user account or another organization."
        />
        <Input
          label="Website"
          value={form.website}
          onChange={f('website')}
          placeholder="https://organization.com"
          className="sm:col-span-2"
        />
        <Textarea
          label="Address"
          rows={2}
          value={form.address}
          onChange={f('address')}
          placeholder="Full physical address"
          className="sm:col-span-2"
        />
        <Textarea
          label="Description"
          rows={2}
          value={form.description}
          onChange={f('description')}
          placeholder="Brief description of the organization"
          className="sm:col-span-2"
        />
      </div>
    </>
  );
}

export default function OrganizationsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canManage = user?.roles?.some((r) => ['COORDINATOR', 'HOD'].includes(r));

  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listOrganizations(p),
    { defaultParams: { limit: 10 } }
  );

  // ── Create state ──────────────────────────────────────────────────────────
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ ...EMPTY_FORM });
  const [createBusy, setCreateBusy] = useState(false);
  const [createErr,  setCreateErr]  = useState('');

  // ── Edit state ────────────────────────────────────────────────────────────
  const [editTarget, setEditTarget] = useState(null);
  const [editForm,   setEditForm]   = useState({ ...EMPTY_FORM });
  const [editBusy,   setEditBusy]   = useState(false);
  const [editErr,    setEditErr]    = useState('');

  // ── Toggle confirm ────────────────────────────────────────────────────────
  const [toggleTarget, setToggleTarget] = useState(null);
  const [toggleBusy,   setToggleBusy]   = useState(false);

  // ── Search ────────────────────────────────────────────────────────────────
  const [searchInput, setSearchInput] = useState('');
  const applySearch = () =>
    setFilter({ search: searchInput.trim() || undefined, page: 1 });

  // ── Create ────────────────────────────────────────────────────────────────
  const create = async () => {
    if (!createForm.name?.trim()) { setCreateErr('Name is required.'); return; }
    setCreateBusy(true); setCreateErr('');
    try {
      const payload = Object.fromEntries(
        Object.entries(createForm).filter(([, v]) => v !== '')
      );
      const created = await createOrganization(payload);
      toastSuccess('Organization created');
      setCreateOpen(false);
      setCreateForm({ ...EMPTY_FORM });
      refresh();
      navigate(`/organizations/${created.id}`);
    } catch (err) {
      const message = getErrorMessage(err);
      setCreateErr(message);
      toastError(message);
    } finally {
      setCreateBusy(false);
    }
  };

  // ── Edit ──────────────────────────────────────────────────────────────────
  const openEdit = (org) => {
    setEditTarget(org);
    setEditForm({
      name:             org.name             || '',
      legalName:        org.legalName        || '',
      organizationType: org.organizationType || '',
      industry:         org.industry         || '',
      city:             org.city             || '',
      country:          org.country          || '',
      phone:            org.phone            || '',
      email:            org.email            || '',
      website:          org.website          || '',
      address:          org.address          || '',
      description:      org.description      || '',
    });
    setEditErr('');
  };

  const saveEdit = async () => {
    if (!editForm.name?.trim()) { setEditErr('Name is required.'); return; }
    setEditBusy(true); setEditErr('');
    try {
      const payload = Object.fromEntries(
        Object.entries(editForm).map(([k, v]) => [k, v === '' ? null : v])
      );
      await updateOrganization(editTarget.id, payload);
      toastSuccess('Organization updated');
      setEditTarget(null);
      refresh();
    } catch (err) {
      setEditErr(getErrorMessage(err));
    } finally {
      setEditBusy(false);
    }
  };

  // ── Toggle active ─────────────────────────────────────────────────────────
  const toggleActive = async () => {
    setToggleBusy(true);
    try {
      await updateOrganization(toggleTarget.id, { isActive: !toggleTarget.isActive });
      toastSuccess(toggleTarget.isActive ? 'Organization deactivated' : 'Organization activated');
      setToggleTarget(null);
      refresh();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setToggleBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Organizations"
        subtitle="Partner companies, NGOs and government bodies hosting students. Open an organization to view its details and contacts."
        actions={
          canManage
            ? <Button onClick={() => { setCreateForm({ ...EMPTY_FORM }); setCreateErr(''); setCreateOpen(true); }}>
                New organization
              </Button>
            : null
        }
      />

      {/* ── Filters ──────────────────────────────────────────────────────── */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex gap-2">
          <Input
            type="search"
            aria-label="Search organizations by name"
            placeholder="Search by name…"
            className="w-full sm:w-64"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') applySearch(); }}
          />
          <Button variant="secondary" onClick={applySearch}>Search</Button>
        </div>
        <Select
          aria-label="Filter by organization type"
          className="w-full sm:w-48"
          value={params.organizationType || ''}
          onChange={(e) => setFilter({ organizationType: e.target.value || undefined, page: 1 })}
        >
          <option value="">All types</option>
          {ORGANIZATION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </Select>
        <Select
          aria-label="Filter by active status"
          className="w-full sm:w-40"
          value={params.isActive === undefined ? '' : String(params.isActive)}
          onChange={(e) => setFilter({ isActive: e.target.value === '' ? undefined : e.target.value, page: 1 })}
        >
          <option value="">All statuses</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </Select>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorState message={getErrorMessage(error)} onRetry={refresh} />
        </div>
      )}

      {/* ── Table ────────────────────────────────────────────────────────── */}
      <Card>
        <CardHeader
          title="Organization directory"
          subtitle={loading ? 'Loading organizations…' : `${meta.total ?? data.length} organization${(meta.total ?? data.length) === 1 ? '' : 's'} found`}
        />
        <CardBody>
          {loading ? (
            <SkeletonRow rows={6} />
          ) : data.length === 0 ? (
            <EmptyState
              title="No organizations"
              description="No organizations match the current filters."
              action={canManage
                ? <Button onClick={() => { setCreateForm({ ...EMPTY_FORM }); setCreateErr(''); setCreateOpen(true); }}>New organization</Button>
                : null}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Organizations matching the current filters</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-2 py-2 font-medium">Name</th>
                    <th scope="col" className="px-2 py-2 font-medium">Type</th>
                    <th scope="col" className="px-2 py-2 font-medium">Industry</th>
                    <th scope="col" className="px-2 py-2 font-medium">City</th>
                    <th scope="col" className="px-2 py-2 font-medium">Phone</th>
                    <th scope="col" className="px-2 py-2 font-medium">Email</th>
                    <th scope="col" className="px-2 py-2 font-medium">Status</th>
                    <th scope="col" className="px-2 py-2 font-medium">Created</th>
                    {canManage && <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Actions</span></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50">
                      <td className="px-2 py-2.5 font-medium text-slate-800">
                        <button
                          type="button"
                          className="text-left hover:text-indigo-600 focus:outline-none focus-visible:underline"
                          onClick={() => navigate(`/organizations/${o.id}`)}
                          aria-label={`View organization ${o.name}`}
                        >
                          {o.name}
                          {o.legalName && o.legalName !== o.name && (
                            <span className="block text-[10px] font-normal text-slate-400">{o.legalName}</span>
                          )}
                        </button>
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">{o.organizationType || '—'}</td>
                      <td className="px-2 py-2.5 text-slate-500">{o.industry || '—'}</td>
                      <td className="px-2 py-2.5 text-slate-500">{o.city || '—'}</td>
                      <td className="px-2 py-2.5 text-slate-500">{o.phone || '—'}</td>
                      <td className="px-2 py-2.5 text-slate-500">
                        {o.email
                          ? <a href={`mailto:${o.email}`} className="text-indigo-600 hover:underline">{o.email}</a>
                          : '—'}
                      </td>
                      <td className="px-2 py-2.5">
                        <StatusBadge status={o.isActive ? 'ACTIVE' : 'INACTIVE'} />
                      </td>
                      <td className="px-2 py-2.5 text-slate-400 text-xs">{formatDateTime(o.createdAt)}</td>
                      {canManage && (
                        <td className="px-2 py-2.5">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={(e) => { e.stopPropagation(); openEdit(o); }}
                            >
                              Edit
                            </Button>
                            <Button
                              variant={o.isActive ? 'danger' : 'secondary'}
                              size="sm"
                              onClick={(e) => { e.stopPropagation(); setToggleTarget(o); }}
                            >
                              {o.isActive ? 'Deactivate' : 'Activate'}
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => navigate(`/organizations/${o.id}`)}
                            >
                              View
                            </Button>
                          </div>
                        </td>
                      )}
                      {!canManage && (
                        <td className="px-2 py-2.5 text-right">
                          <button
                            type="button"
                            className="text-xs text-indigo-600 hover:text-indigo-700"
                            onClick={() => navigate(`/organizations/${o.id}`)}
                          >
                            View
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPageChange={setPage} />

      {/* ── Create Modal ─────────────────────────────────────────────────── */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New organization"
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={createBusy}>Cancel</Button>
            <Button onClick={create} loading={createBusy}>Create</Button>
          </div>
        }
      >
        <OrgForm form={createForm} setForm={setCreateForm} err={createErr} />
      </Modal>

      {/* ── Edit Modal ───────────────────────────────────────────────────── */}
      {editTarget && (
        <Modal
          open
          onClose={() => setEditTarget(null)}
          title={`Edit — ${editTarget.name}`}
          size="lg"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditTarget(null)} disabled={editBusy}>Cancel</Button>
              <Button onClick={saveEdit} loading={editBusy}>Save changes</Button>
            </div>
          }
        >
          <OrgForm form={editForm} setForm={setEditForm} err={editErr} />
        </Modal>
      )}

      {/* ── Toggle confirm ───────────────────────────────────────────────── */}
      {toggleTarget && (
        <ConfirmDialog
          open
          onClose={() => setToggleTarget(null)}
          onConfirm={toggleActive}
          loading={toggleBusy}
          title={toggleTarget.isActive ? `Deactivate ${toggleTarget.name}?` : `Activate ${toggleTarget.name}?`}
          message={
            toggleTarget.isActive
              ? 'The organization will be hidden from active listings. Existing placements and history are preserved.'
              : 'The organization will become available for new placements and opportunities.'
          }
        />
      )}
    </div>
  );
}
