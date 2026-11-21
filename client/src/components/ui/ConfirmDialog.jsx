import { useId, useRef } from 'react';
import Modal from './Modal';
import Button from './Button';

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  loading = false,
  busy,
  footer,
}) {
  const generatedId = useId();
  const messageId = `confirm-message-${generatedId}`;
  const cancelRef = useRef(null);
  const isBusy = Boolean(loading || busy);

  const defaultFooter = (
    <div className="flex flex-wrap justify-end gap-2" data-no-print>
      <Button ref={cancelRef} variant="secondary" onClick={onClose} disabled={isBusy}>
        {cancelLabel}
      </Button>
      <Button
        variant={tone === 'danger' ? 'danger' : 'primary'}
        onClick={onConfirm}
        loading={isBusy}
      >
        {confirmLabel}
      </Button>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      describedBy={message ? messageId : undefined}
      initialFocusRef={cancelRef}
      footer={footer ?? defaultFooter}
    >
      {message && (
        <p id={messageId} className="text-sm leading-relaxed text-slate-600">
          {message}
        </p>
      )}
    </Modal>
  );
}
