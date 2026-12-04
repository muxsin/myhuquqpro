let logoutFromPath: string | null = null;

function readCurrentPathname(): string {
  if (typeof window === 'undefined') {
    return '';
  }
  return window.location.pathname;
}

export function beginLogout(pathname = readCurrentPathname()): void {
  logoutFromPath = pathname;
}

export function clearLogout(): void {
  logoutFromPath = null;
}

export function isLoggingOutOnCurrentPath(): boolean {
  if (logoutFromPath === null) {
    return false;
  }
  if (readCurrentPathname() === logoutFromPath) {
    return true;
  }
  logoutFromPath = null;
  return false;
}
