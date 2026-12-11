import { WEB_URL } from '@/src/core/config';

/**
 * Invite links (PLAN.md 7): the admin shares a link that signs the new player in with their
 * temporary password and lands them on "Choose your password". The username and password ride in
 * the URL fragment (after #): browsers never send it to a server, so it stays out of Nginx and
 * Cloudflare logs. The app clears it from the address bar as soon as it reads it, and the password
 * stops working once they choose their own.
 */
export function inviteLink(username: string, password: string): string {
  return `${WEB_URL}/welcome#u=${encodeURIComponent(username)}&p=${encodeURIComponent(password)}`;
}

export function readInvite(url: string | null | undefined): { username: string; password: string } | null {
  const hash = url?.split('#')[1];
  if (!hash) return null;
  const params = new URLSearchParams(hash);
  const username = params.get('u');
  const password = params.get('p');
  return username && password ? { username, password } : null;
}

export function inviteMessage(name: string, league: string | undefined, username: string, password: string): string {
  return [
    `Hey ${name}, welcome to Arena! You're in${league ? ` the ${league} league` : ''}.`,
    '',
    'Tap to sign in and choose your own password:',
    inviteLink(username, password),
    '',
    `Username: ${username}`,
    `Temporary password: ${password}`,
  ].join('\n');
}

// The temporary password from an invite, kept in memory only, so "Choose your password" can skip
// asking for it. Cleared once the new password is saved.
let pending: string | null = null;
export const invitePassword = {
  set: (p: string | null) => {
    pending = p;
  },
  peek: () => pending,
};
