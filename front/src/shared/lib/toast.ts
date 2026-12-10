type ToastRequestListener = () => void;

const listeners = new Set<ToastRequestListener>();
const readyWaiters = new Set<() => void>();
let toasterMounted = false;

export function setToasterMounted(mounted: boolean): void {
  toasterMounted = mounted;
  if (mounted) {
    for (const resolve of readyWaiters) {
      resolve();
    }
    readyWaiters.clear();
  }
}

export function waitForToasterReady(): Promise<void> {
  if (toasterMounted || listeners.size === 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    readyWaiters.add(resolve);
  });
}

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

export async function toastSuccess(message: string): Promise<void> {
  notifyToastRequest();
  const [{ toast }] = await Promise.all([import('sonner'), waitForToasterReady()]);
  toast.success(message);
}

export async function toastError(message: string): Promise<void> {
  notifyToastRequest();
  const [{ toast }] = await Promise.all([import('sonner'), waitForToasterReady()]);
  toast.error(message);
}
