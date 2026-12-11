/** The message of an API error body ({ error: { code, message } }), or a fallback. */
export function apiMessage(error: unknown, fallback: string): string {
  const message = (error as { error?: { message?: unknown } } | undefined)?.error?.message;
  return typeof message === 'string' && message ? message : fallback;
}
