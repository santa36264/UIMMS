import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createEvaluation, listTemplates } from './api';
import { listOwnPlacements } from '../companySupervisors/api';
import { listMyAssignments } from '../supervisorAssignments/api';
import { useAuthStore } from '../../stores/authStore';
import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import { Select } from '../../components/ui/Form';
import { getErrorMessage } from '../../services/api';

/**
 * Create a DRAFT evaluation as a COMPANY or ACADEMIC supervisor.
 * Scoring happens on the evaluation detail page (DRAFT is editable).
 */
export default function CreateEvaluationModal({ open, onClose, onCreated }) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const evaluationType = user?.roles?.includes('COMPANY_SUPERVISOR') ? 'COMPANY' : 'ACADEMIC';

  const [placements, setPlacements] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm({});
    setErr('');
    const load = async () => {
      try {
        const [tBody] = await Promise.all([
          listTemplates({ evaluationType, isActive: true, limit: 100 }),
        ]);
        setTemplates(tBody.items || []);
      } catch {
        setTemplates([]);
      }
      try {
        if (evaluationType === 'COMPANY') {
          const body = await listOwnPlacements({ limit: 100 });
          setPlacements((body.items || []).filter((p) => p.status === 'ACTIVE').map((p) => ({
            id: p.id,
            label: `${p.student?.user?.firstName} ${p.student?.user?.lastName} · ${p.organization?.name || ''}`,
          })));
        } else {
          const body = await listMyAssignments({ limit: 100 });
          setPlacements((body.items || [])
            .filter((a) => a.placement?.status === 'ACTIVE')
            .map((a) => ({
              id: a.placementId,
              label: `${a.placement?.student?.user?.firstName} ${a.placement?.student?.user?.lastName} · ${a.placement?.organization?.name || ''}`,
            })));
        }
      } catch {
        setPlacements([]);
      }
    };
    load();
  }, [open, evaluationType]);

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
      title={`New ${evaluationType} evaluation`}
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={create} loading={busy}>Create draft</Button>
        </div>
      }
    >
      {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      <div className="space-y-3">
        <Select label="Placement" required value={form.placementId || ''} onChange={(e) => setForm((f) => ({ ...f, placementId: e.target.value }))}>
          <option value="">Select placement</option>
          {placements.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </Select>
        <Select label="Evaluation template" required value={form.evaluationTemplateId || ''} onChange={(e) => setForm((f) => ({ ...f, evaluationTemplateId: e.target.value }))}>
          <option value="">Select template</option>
          {templates.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.totalPoints} pts)</option>)}
        </Select>
      </div>
    </Modal>
  );
}