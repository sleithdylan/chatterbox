import personaData from "./persona-data";
import { parsePersonaData, type PersonaData } from "./persona-data-schema";

/**
 * Reads `persona-data.ts` (gitignored — copy `persona-data.example.ts` to create it)
 * and validates it against the schema. Not unit-tested directly since it depends on
 * that untracked file; see `persona-data.test.ts` for validation coverage.
 */
export function loadPersonaData(): PersonaData {
  return parsePersonaData(personaData);
}
