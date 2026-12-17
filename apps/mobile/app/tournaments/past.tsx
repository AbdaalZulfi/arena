import { WithNav } from '@/src/core/shell/SideNav';
import { PastTournamentsScreen } from '@/src/core/tournaments/PastTournamentsScreen';

export default function PastTournamentsRoute() {
  return (
    <WithNav tab="events">
      <PastTournamentsScreen />
    </WithNav>
  );
}
