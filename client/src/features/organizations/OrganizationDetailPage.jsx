import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  getOrganization,
  updateOrganization,
  listContacts,
  createContact,
  updateContact,
} from './api';
import { useAuthStore } from '../../stores/authStore';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Input, Select, Textarea, Checkbox } from '../../components/ui/Form';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { CenterSpinner } from '../../components/ui/Spinner';
import { ErrorState } from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import Badge from '../../components/ui/Badge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';
import { ORGANIZATION_TYPES } from '../../constants';

const EDITABLE_FIELDS = [
  'name', 'legalName', 'organizationType', 'industry', 'city', 'region', 'country',
  'address', 'phone', 'email', 'website', 'description',
];

export default function OrganizationDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canManage = user?.roles?.some((r) => ['COORDINATOR', 'HOD'].includes(r));

  const [org, setOrg] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({});    // org edit form
  const [contactModal, setContactModal] = useState(false);
  const [contactForm, setContactForm] = useState({});
  const [editingContact, setEditingContact] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [orgData, contactData] = await Promise.all([
        getOrganization(id),
        listContacts(id, { limit: 50 }).catch(() => ({ data: [] })),
      ]);
      setOrg(orgData);
      setContacts(contactData.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) return <CenterSpinner message="Loading organization…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!org) return null;

  const saveOrg = async (form) => {
    setBusy(true);
    try {
      await updateOrganization(org.id, form);
      toastSuccess('Organization updated');
      setEditOpen(false);
      await load();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const saveContact = async () => {
    setBusy(true);
    try {
      const payload = {
        name: contactForm.name,
        jobTitle: contactForm.jobTitle || undefined,
        email: contactForm.email || undefined,
        phone: contactForm.phone || undefined,
        isPrimary: Boolean(contactForm.isPrimary),
      };
      if (editingContact) {
        await updateContact(org.id, editingContact.id, payload);
      } else {
        await createContact(org.id, payload);
      }
      toastSuccess('Contact saved');
      setContactModal(false);
      await load();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        backTo={() => navigate('/organizations')}
        title={org.name}
        subtitle={`${org.organizationType || 'Organization'} · ${org.city || 'No city'}${org.email ? ` · ${org.email}` : ''} · review details and contacts below`}
        actions={
          <>
            {org.isActive ? <StatusBadge status="ACTIVE" /> : <StatusBadge status="INACTIVE" />}
            {canManage && (
              <Button variant="secondary" onClick={() => {
                const f = {};
                for (const field of EDITABLE_FIELDS) f[field] = org[field] ?? '';
                setEditForm(f);
                setEditOpen(true);
              }}>
                Edit
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Organization details" subtitle="Registered information and contact channels." />
          <CardBody>
            <dl className="grid gap-3 sm:grid-cols-2">
              {[
                ['Legal name', org.legalName],
                ['Industry', org.industry],
                ['Address', org.address],
                ['City', org.city],
                ['Region', org.region],
                ['Country', org.country],
                ['Phone', org.phone],
                ['Email', org.email],
                ['Website', org.website],
                ['Created', formatDateTime(org.createdAt)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs font-medium text-slate-500">{label}</dt>
                  <dd className="text-sm text-slate-800">{value || '—'}</dd>
                </div>
              ))}
            </dl>
            {org.description && (
              <div className="mt-4 sm:col-span-2">
                <p className="text-xs font-medium text-slate-500">Description</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{org.description}</p>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Contacts"
            subtitle={loading ? 'Loading contacts…' : `${contacts.length} contact${contacts.length === 1 ? '' : 's'} on file`}
            action={canManage ? (
              <Button size="sm" onClick={() => { setEditingContact(null); setContactForm({}); setContactModal(true); }}>
                Add
              </Button>
            ) : null}
          />
          <CardBody className="space-y-2">
            {contacts.length === 0 && <p className="text-sm text-slate-400">No contacts yet.</p>}
            {contacts.map((c) => (
              <div key={c.id} className="rounded-md border border-slate-100 px-3 py-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-800">{c.name}</span>
                  {c.isPrimary && <Badge tone="blue" size="sm">Primary</Badge>}
                </div>
                {c.jobTitle && <p className="text-xs text-slate-500">{c.jobTitle}</p>}
                {(c.email || c.phone) && <p className="text-xs text-slate-500">{c.email}{c.phone ? ` · ${c.phone}` : ''}</p>}
                {canManage && (
                  <button
                    type="button"
                    className="mt-1 text-xs text-indigo-600 hover:text-indigo-700"
                    onClick={() => {
                      setEditingContact(c);
                      setContactForm({
                        name: c.name,
                        jobTitle: c.jobTitle || '',
                        email: c.email || '',
                        phone: c.phone || '',
                        isPrimary: c.isPrimary,
                      });
                      setContactModal(true);
                    }}
                  >
                    Edit
                  </button>
                )}
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit organization"
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={() => saveOrg(editForm)} loading={busy}>Save</Button>
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Name" required value={editForm.name || ''} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} />
          <Input label="Legal name" value={editForm.legalName || ''} onChange={(e) => setEditForm((f) => ({ ...f, legalName: e.target.value }))} />
          <Select label="Type" value={editForm.organizationType || ''} onChange={(e) => setEditForm((f) => ({ ...f, organizationType: e.target.value }))}>
            <option value="">Select type</option>
            {ORGANIZATION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
          <Input label="Industry" value={editForm.industry || ''} onChange={(e) => setEditForm((f) => ({ ...f, industry: e.target.value }))} />
          <Input label="City" value={editForm.city || ''} onChange={(e) => setEditForm((f) => ({ ...f, city: e.target.value }))} />
          <Input label="Region" value={editForm.region || ''} onChange={(e) => setEditForm((f) => ({ ...f, region: e.target.value }))} />
          <Input label="Country" value={editForm.country || ''} onChange={(e) => setEditForm((f) => ({ ...f, country: e.target.value }))} />
          <Input label="Phone" value={editForm.phone || ''} onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))} />
          <Input label="Email" type="email" value={editForm.email || ''} onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))} />
          <Input label="Website" value={editForm.website || ''} onChange={(e) => setEditForm((f) => ({ ...f, website: e.target.value }))} />
          <Textarea label="Address" rows={2} value={editForm.address || ''} onChange={(e) => setEditForm((f) => ({ ...f, address: e.target.value }))} className="sm:col-span-2" />
          <Textarea label="Description" rows={2} value={editForm.description || ''} onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))} className="sm:col-span-2" />
        </div>
      </Modal>

      <Modal
        open={contactModal}
        onClose={() => setContactModal(false)}
        title={editingContact ? 'Edit contact' : 'Add contact'}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setContactModal(false)} disabled={busy}>Cancel</Button>
            <Button onClick={saveContact} loading={busy}>Save</Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Input label="Name" required value={contactForm.name || ''} onChange={(e) => setContactForm((f) => ({ ...f, name: e.target.value }))} />
          <Input label="Job title" value={contactForm.jobTitle || ''} onChange={(e) => setContactForm((f) => ({ ...f, jobTitle: e.target.value }))} />
          <Input label="Email" type="email" value={contactForm.email || ''} onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value }))} />
          <Input label="Phone" value={contactForm.phone || ''} onChange={(e) => setContactForm((f) => ({ ...f, phone: e.target.value }))} />
          <Checkbox label="Primary contact" checked={contactForm.isPrimary} onChange={(e) => setContactForm((f) => ({ ...f, isPrimary: e.target.checked }))} />
        </div>
      </Modal>
    </div>
  );
}