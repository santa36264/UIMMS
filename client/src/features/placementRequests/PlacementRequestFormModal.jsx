import { useEffect, useState } from 'react';
import { createPlacementRequest, updatePlacementRequest } from './api';
import { listOrganizations } from '../organizations/api';
import { loadAcademicYearOptions, loadDepartmentOptions } from '../../utils/options';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import { Input, Textarea, Select } from '../../components/ui/Form';
import { getErrorMessage } from '../../services/api';
import { toastSuccess } from '../../components/ui/Toast';

/**
 * Create/edit a placement request. Only students may submit requests.
 * Reference options are derived from real API data:
 *  - Organizations: GET /organizations
 *  - Academic year + department: distinct values from enriched resources
 *    that carry {id,name} (no catalog endpoints exist).
 */
export default function PlacementRequestFormModal({ open, onClose, existing, onSaved }) {
  const isEdit = Boolean(existing);
  const [organizations, setOrganizations] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setNotice('');
    setForm({
      organizationId: existing?.organizationId || '',
      academicYearId: existing?.academicYearId || '',
      departmentId: existing?.requestedDepartmentId || '',
      reason: existing?.reason || '',
    });
    loadOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, existing]);

  const loadOptions = async () => {
    setLoadingOptions(true);
    try {
      const orgs = await listOrganizations({ limit: 100 });
      setOrganizations(orgs.data || orgs || []);

      // derive academic years + departments from real sources (options.js)
      const [years, departments] = await Promise.all([
        loadAcademicYearOptions(),
        loadDepartmentOptions(),
      ]);
      setAcademicYears(years);
      setDepartments(departments);
    } catch {
      setNotice('Could not load reference data.');
    } finally {
      setLoadingOptions(false);
    }
  };

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    setSubmitting(true);
    const payload = {
      organizationId: form.organizationId,
      academicYearId: form.academicYearId,
      departmentId: form.departmentId,
      reason: form.reason || undefined,
    };
    try {
      if (isEdit) {
        await updatePlacementRequest(existing.id, payload);
      } else {
        await createPlacementRequest(payload);
      }
      onSaved();
      toastSaved();
    } catch (err) {
      setErrors({ form: getErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit placement request' : 'New placement request'}
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} loading={submitting}>
            {isEdit ? 'Save changes' : 'Create draft'}
          </Button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {loadingOptions && <p className="text-xs text-slate-400">Loading reference data…</p>}
        {notice && <p className="text-xs text-amber-600">{notice}</p>}
        {errors.form && <p className="text-xs font-medium text-red-600">{errors.form}</p>}

        <Select
          label="Organization"
          required
          disabled={loadingOptions}
          value={form.organizationId}
          onChange={set('organizationId')}
        >
          <option value="">Select an organization</option>
          {organizations.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </Select>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Academic year"
            required
            disabled={loadingOptions}
            value={form.academicYearId}
            onChange={set('academicYearId')}
          >
            <option value="">Select academic year</option>
            {academicYears.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </Select>
          <Select
            label="Department"
            required
            disabled={loadingOptions}
            value={form.departmentId}
            onChange={set('departmentId')}
          >
            <option value="">Select department</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </div>

        <Textarea
          label="Reason"
          rows={3}
          value={form.reason}
          onChange={set('reason')}
          hint="Optional — explain what you expect to learn or why you chose this organization."
        />

        {academicYears.length === 0 && (
          <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-500">
            No academic year is linked to your account yet. Contact your internship coordinator if this list is empty.
          </p>
        )}
      </form>
    </Modal>
  );
}