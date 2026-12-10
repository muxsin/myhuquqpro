type ToastRequestListener = () => void;

const listeners = new Set<ToastRequestListener>();

export function subscribeToastRequest(listener: ToastRequestListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyToastRequest() {
  for (const listener of listeners) {
    listener();
  }
}

export function toastSuccess(message: string): Promise<void> {
  notifyToastRequest();
  return import('sonner').then(({ toast }) => {
    toast.success(message);
  });
}

export function toastError(message: string): Promise<void> {
  notifyToastRequest();
  return import('sonner').then(({ toast }) => {
    toast.error(message);
  });
}
