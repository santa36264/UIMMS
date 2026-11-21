import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createEvaluation, listTemplates } from './api';
import { listOwnPlacements } from '../companySupervisors/api';
import { listPlacements } from '../placements/api';
import { useAuthStore } from '../../stores/authStore';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import { Select } from '../../components/ui/Form';
import SearchablePicker from '../../components/ui/SearchablePicker';
import { getErrorMessage } from '../../services/api';
import { humanizeStatus } from '../../constants';

/**
 * Create a DRAFT evaluation as a COMPANY or ACADEMIC supervisor.
 * Scoring happens on the evaluation detail page (DRAFT is editable).
 */
export default function CreateEvaluationModal({ open, onClose, onCreated }) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const evaluationType = user?.roles?.includes('COMPANY_SUPERVISOR') ? 'COMPANY' : 'ACADEMIC';

  const [templates, setTemplates] = useState([]);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm({});
    setErr('');
    listTemplates({ evaluationType, isActive: true, limit: 100 })
      .then((tBody) => setTemplates(tBody.data || []))
      .catch(() => setTemplates([]));
  }, [open, evaluationType]);

  // Server-scoped placement picker. COMPANY → own placements with status
  // ACTIVE; ACADEMIC → placements of assigned students with status ACTIVE
  // (listPlacements is AS-scoped and narrows by status server-side).
  const placementFetcher =
    evaluationType === 'COMPANY'
      ? (p) => listOwnPlacements(p)
      : (p) => listPlacements(p);
  const placementLabel = (p) =>
    `${p.student?.user?.firstName} ${p.student?.user?.lastName} · ${p.organization?.name || ''}`;

  const create = async () => {
    if (!form.placementId || !form.evaluationTemplateId) {
      setErr('Select a placement and an evaluation template.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const created = await createEvaluation({
        placementId: form.placementId,
        evaluationType,
        evaluationTemplateId: form.evaluationTemplateId,
      });
      onClose();
      onCreated?.();
      navigate(`/evaluations/${created.id}`);
    } catch (error) {
      setErr(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`New ${humanizeStatus(evaluationType).toLowerCase()} evaluation`}
      size="md"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="brand" onClick={create} loading={busy}>Create draft</Button>
        </div>
      }
    >
      {err && (
        <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {err}
        </p>
      )}
      <div className="space-y-4">
        <div>
          <SearchablePicker
            label="Placement — required"
            name="eval-placement"
            value={form.placementId || ''}
            onChange={(id) => setForm((f) => ({ ...f, placementId: id }))}
            fetcher={placementFetcher}
            baseParams={{ status: 'ACTIVE' }}
            getLabel={placementLabel}
            placeholder="Search student or organization…"
          />
          <p className="mt-1 text-xs text-slate-500">
            Only active placements you are allowed to evaluate are shown.
          </p>
        </div>
        <Select
          label="Evaluation template"
          required
          value={form.evaluationTemplateId || ''}
          onChange={(e) => setForm((f) => ({ ...f, evaluationTemplateId: e.target.value }))}
          hint="A draft is created first; scores are entered on the next screen."
        >
          <option value="">Select template</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>{t.name} ({t.totalPoints} pts)</option>
          ))}
        </Select>
      </div>
    </Modal>
  );
}
