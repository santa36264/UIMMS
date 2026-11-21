import { useEffect, useState } from 'react';
import {
  listBrandingConfigs, createBrandingConfig, updateBrandingConfig,
} from './api';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import { Input } from '../../components/ui/Form';
import Modal from '../../components/ui/Modal';
import Badge from '../../components/ui/Badge';
import { SkeletonRow } from '../../components/ui/Skeleton';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

const EMPTY = {
  universityName: '', collegeName: '', address: '', phone: '', email: '',
  website: '', referencePrefix: 'KIOT/UIL', referenceStartNumber: '1', isActive: true,
};

function normalizeWebsite(raw) {
  const value = String(raw || '').trim();
  if (!value) return undefined;
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`;
}

export default function BrandingConfigPage() {
  const [configs, setConfigs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');
  const [open, setOpen]       = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm]       = useState({ ...EMPTY });
  const [busy, setBusy]       = useState(false);
  const [formError, setFormError] = useState('');

  const load = async () => {
    setLoading(true); setError('');
    try { setConfigs(await listBrandingConfigs()); }
    catch (e) { setError(getErrorMessage(e)); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const field = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  const openCreate = () => { setEditTarget(null); setForm({ ...EMPTY }); setFormError(''); setOpen(true); };
  const openEdit   = c  => { setEditTarget(c);    setForm({ universityName: c.universityName, collegeName: c.collegeName ?? '', address: c.address ?? '', phone: c.phone ?? '', email: c.email ?? '', website: c.website ?? '', referencePrefix: c.referencePrefix, referenceStartNumber: String(c.referenceStartNumber), isActive: c.isActive }); setFormError(''); setOpen(true); };

  const save = async () => {
    if (!form.universityName.trim()) { setFormError('University name is required.'); return; }
    setBusy(true); setFormError('');
    try {
      const payload = {
        universityName: form.universityName.trim(),
        collegeName:    form.collegeName.trim() || undefined,
        address:        form.address.trim()  || undefined,
        phone:          form.phone.trim()    || undefined,
        email:          form.email.trim()    || undefined,
        website: normalizeWebsite(form.website),
        referencePrefix: form.referencePrefix.trim() || undefined,
        referenceStartNumber: form.referenceStartNumber ? Number(form.referenceStartNumber) : undefined,
        isActive: form.isActive,
      };
      if (editTarget) await updateBrandingConfig(editTarget.id, payload);
      else            await createBrandingConfig(payload);
      toastSuccess(editTarget ? 'Configuration updated' : 'Configuration created');
      setOpen(false);
      load();
    } catch (e) { setFormError(getErrorMessage(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="University branding"
        subtitle="Manage official branding configurations here: document headers, contact details and reference number prefixes. Create or edit a configuration below to update the values used by generated documents."
        actions={<Button onClick={openCreate}>New configuration</Button>}
      />

      {loading ? <Card><CardBody><SkeletonRow rows={3} /></CardBody></Card> :
       error    ? <ErrorState message={error} onRetry={load} /> :
       configs.length === 0 ? (
        <EmptyState
          title="No branding configuration"
          description="Create a configuration to enable official document headers."
          action={<Button onClick={openCreate}>Create configuration</Button>}
        />
       ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {configs.map(c => (
            <Card key={c.id}>
              <CardHeader
                title={c.universityName}
                subtitle={c.collegeName}
                action={<Badge tone={c.isActive ? 'green' : 'slate'} size="sm">{c.isActive ? 'Active' : 'Inactive'}</Badge>}
              />
              <CardBody className="text-sm text-slate-600 space-y-1">
                {c.address && <p>{c.address}</p>}
                {c.phone   && <p>Phone: {c.phone}</p>}
                {c.email   && <p>Email: {c.email}</p>}
                {c.website && <p>Website: {c.website}</p>}
                <p className="font-medium text-slate-800">Reference prefix: <span className="font-normal">{c.referencePrefix}</span></p>
                <p className="text-slate-400 text-xs">Last updated {formatDateTime(c.updatedAt)}</p>
                <div className="pt-2">
                  <Button size="sm" variant="secondary" onClick={() => openEdit(c)}>Edit</Button>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
       )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editTarget ? 'Edit branding configuration' : 'New branding configuration'}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={save} loading={busy}>Save</Button>
          </div>
        }
      >
        <div className="space-y-3">
          {formError && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
          <Input
            label="University name"
            required
            value={form.universityName}
            onChange={field('universityName')}
            placeholder="e.g. Wollo University"
            error={formError.includes('University name') ? 'University name is required.' : undefined}
          />
          <Input
            label="College / Institute name"
            value={form.collegeName}
            onChange={field('collegeName')}
            placeholder="e.g. Kombolcha Institute of Technology"
          />
          <Input label="Address" value={form.address} onChange={field('address')} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Phone" value={form.phone} onChange={field('phone')} />
            <Input label="Email" type="email" value={form.email} onChange={field('email')} />
          </div>
          <Input
            label="Website"
            value={form.website}
            onChange={field('website')}
            placeholder="example.edu.et"
            hint="Optional. https:// is added automatically if you omit a scheme."
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Reference prefix"
              value={form.referencePrefix}
              onChange={field('referencePrefix')}
              placeholder="e.g. KIOT/UIL"
              hint="Used at the start of generated document reference numbers."
            />
            <Input
              label="Starting number"
              type="number"
              min={1}
              value={form.referenceStartNumber}
              onChange={field('referenceStartNumber')}
              hint="Next reference number to use for this configuration."
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
