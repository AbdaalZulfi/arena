/**
 * Shape of a game definition (games/<id>.json, PLAN.md 1.1).
 * The server owns these files; the app receives them from GET /games and /bootstrap.
 * Once the OpenAPI client is generated (milestone 3) this type should come from there.
 */
export interface GameRoleDefault {
  name: string;
  color: string;
  icon: string;
}

export interface GameDefinition {
  id: string;
  name: string;
  shortName: string;
  characterNoun: { one: string; many: string };
  defaultRoles: GameRoleDefault[];
  score: { label: string; min: number; max: number };
  matchRef: { label: string; pattern: string };
  accountFields: { key: string; label: string }[];
  seedCharacters: string;
  connector: string | null;
}
