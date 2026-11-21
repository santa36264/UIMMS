import { useEffect, useState } from 'react';
import { createPlacementRequest, updatePlacementRequest } from './api';
import { listOrganizations } from '../organizations/api';
import { loadAcademicYearOptions } from '../../utils/options';
import { getUserMe } from '../users/api';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import { Textarea, Select } from '../../components/ui/Form';
import { getErrorMessage } from '../../services/api';
import { toastSuccess } from '../../components/ui/Toast';

/**
 * Create/edit a placement request (students only).
 *
 * Department is ALWAYS the student's own department — derived from their
 * profile server-side and shown read-only in the UI. The student cannot
 * choose a different department.
 */
export default function PlacementRequestFormModal({ open, onClose, existing, onSaved }) {
  const isEdit = Boolean(existing);
  const [organizations,   setOrganizations]   = useState([]);
  const [academicYears,   setAcademicYears]   = useState([]);
  const [studentDept,     setStudentDept]     = useState(null);   // { id, name }
  const [loadingOptions,  setLoadingOptions]  = useState(false);
  const [form,            setForm]            = useState({});
  const [errors,          setErrors]          = useState({});
  const [submitting,      setSubmitting]      = useState(false);
  const [notice,          setNotice]          = useState('');

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setNotice('');
    setForm({
      organizationId: existing?.organizationId || '',
      academicYearId: existing?.academicYearId || '',
      reason:         existing?.reason         || '',
    });
    loadOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, existing]);

  const loadOptions = async () => {
    setLoadingOptions(true);
    try {
      const [orgs, years, me] = await Promise.all([
        listOrganizations({ limit: 100 }),
        loadAcademicYearOptions(),
        getUserMe(),
      ]);
      setOrganizations(orgs.data || orgs || []);
      setAcademicYears(years);

      // Derive the student's own department from their profile
      const dept = me?.profile?.student?.department;
      if (dept) setStudentDept(dept);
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
    // departmentId is NOT sent — server always uses the student's own dept
    const payload = {
      organizationId: form.organizationId,
      academicYearId: form.academicYearId,
      reason:         form.reason || undefined,
    };
    try {
      if (isEdit) {
        await updatePlacementRequest(existing.id, payload);
      } else {
        await createPlacementRequest(payload);
      }
      toastSuccess(isEdit ? 'Request updated' : 'Draft created');
      onSaved();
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
        <p className="text-sm text-slate-600">
          Choose the organization and academic year for your request. Your department is set automatically from your profile.
        </p>
        {loadingOptions && <p role="status" className="text-xs text-slate-400">Loading reference data…</p>}
        {notice && <p role="status" className="text-xs text-amber-600">{notice}</p>}
        {errors.form && <p role="alert" className="text-xs font-medium text-red-600">{errors.form}</p>}

        <Select
          label="Organization"
          required
          disabled={loadingOptions}
          value={form.organizationId}
          onChange={set('organizationId')}
        >
          <option value="">Select an organization</option>
          {organizations.map((o) => (
            <option key={o.id} value={o.id}>{o.name}</option>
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
              <option key={y.id} value={y.id}>{y.name}</option>
            ))}
          </Select>

          {/* Department is read-only — always the student's own department */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Department <span className="text-slate-400">(auto)</span>
            </label>
            <div className="flex h-9 items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700">
              {loadingOptions
                ? <span className="text-slate-400 text-xs">Loading…</span>
                : studentDept
                  ? studentDept.name
                  : <span className="text-slate-400 text-xs">Not assigned to a department</span>
              }
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Requests are always submitted to your own department.
            </p>
          </div>
        </div>

        <Textarea
          label="Reason"
          rows={3}
          value={form.reason}
          onChange={set('reason')}
          hint="Optional — explain what you expect to learn or why you chose this organization."
        />

        {academicYears.length === 0 && !loadingOptions && (
          <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-500">
            No academic year is linked to your account yet. Contact your coordinator if this list is empty.
          </p>
        )}
      </form>
    </Modal>
  );
}
