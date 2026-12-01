/**
 * Resolves backend API URLs for both web deployments (relative /api/*)
 * and native Capacitor Android/iOS builds (absolute VITE_API_BASE_URL when configured).
 */
export function getApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const baseUrl = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!baseUrl) {
    return normalizedPath;
  }
  return `${baseUrl}${normalizedPath}`;
}
