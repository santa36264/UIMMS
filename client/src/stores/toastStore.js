import { create } from 'zustand';

let nextId = 0;

export const useToastStore = create((set) => ({
  toasts: [],
  push: (type, message) => {
    const id = ++nextId;
    set((state) => ({ toasts: [...state.toasts, { id, type, message }] }));
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, 5000);
  },
  success: (message) => set((state) => { /* replaced below */ }),
  dismiss: (id) =>
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

export function toastSuccess(message) {
  useToastStore.getState().push('success', message);
}

export function toastError(message) {
  useToastStore.getState().push('error', message);
}

export function toastInfo(message) {
  useToastStore.getState().push('info', message);
}

export default useToastStore;