import { WithNav } from '@/src/core/shell/SideNav';
import { NewTournamentScreen } from '@/src/core/tournaments/NewTournamentScreen';

export default function NewTournamentRoute() {
  return (
    <WithNav tab="events">
      <NewTournamentScreen />
    </WithNav>
  );
}
