import { linkSuperset, unlinkSuperset, type SupersetTable } from '../db/repo/templates';
import { showMenu, type MenuOption } from './menu';

type Row = { id: number; name: string; supersetGroup: number | null };

/** How a chosen pairing is applied. Usually a straight write; see `tableSuperset`. */
export type SupersetActions = {
  link: (partnerId: number, id: number) => void;
  unlink: (id: number) => void;
};

/** The ordinary case: link and unlink the rows of one table directly. */
export const tableSuperset = (table: SupersetTable): SupersetActions => ({
  link: (partnerId, id) => linkSuperset(table, partnerId, id),
  unlink: (id) => unlinkSuperset(table, id),
});

/**
 * Menu entries for pairing an exercise with another on the same template/day. "Superset with…"
 * opens a second sheet listing the candidates (everything not already in its group).
 */
export function supersetMenuOptions(ex: Row, all: Row[], actions: SupersetActions): MenuOption[] {
  const options: MenuOption[] = [];
  const candidates = all.filter((o) => o.id !== ex.id && (ex.supersetGroup === null || o.supersetGroup !== ex.supersetGroup));
  if (candidates.length > 0) {
    options.push({
      label: ex.supersetGroup === null ? 'Superset with…' : 'Add to superset…',
      onPress: () =>
        showMenu(
          `Superset ${ex.name} with`,
          candidates.map((c) => ({ label: c.name, onPress: () => actions.link(c.id, ex.id) })),
        ),
    });
  }
  if (ex.supersetGroup !== null) options.push({ label: 'Remove from superset', onPress: () => actions.unlink(ex.id) });
  return options;
}
