import { Redirect } from 'expo-router';

import { useSession } from '@/src/core/session/SessionProvider';
import { AdminScreen } from '@/src/core/settings/AdminScreen';

/** Everything only an admin can do. */
export default function AdminRoute() {
  const { me } = useSession();
  if (me?.role !== 'ADMIN') return <Redirect href="/settings" />;
  return <AdminScreen />;
}
