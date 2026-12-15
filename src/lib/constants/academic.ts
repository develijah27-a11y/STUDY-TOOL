import {
  buildUgandaInstitutions,
  buildUgandaProgrammes,
} from "@/lib/constants/uganda-institutions-seed";

const SEED_NOW = "2026-01-01T00:00:00.000Z";
const SEEDED_INSTITUTIONS = buildUgandaInstitutions(SEED_NOW);
const SEEDED_PROGRAMMES = buildUgandaProgrammes(SEED_NOW);

export const INSTITUTION_MAP: Record<string, string> = Object.fromEntries(
  SEEDED_INSTITUTIONS.map((inst) => [inst.id, inst.name])
);

export const PROGRAMME_MAP: Record<string, string> = {
  ...Object.fromEntries(SEEDED_PROGRAMMES.map((prog) => [prog.id, prog.name])),
  "prog-bit": "Bachelor of Information Technology",
  "prog-bee": "Bachelor of Electrical Engineering",
  "prog-bce": "Bachelor of Civil Engineering",
  "prog-voc-elec": "Electrical Installation",
  "prog-voc-auto": "Automotive & Power Mechanics",
  "prog-other": "Academic Studies",
};

export function getInstitutionName(idOrName?: string): string {
  if (!idOrName) return "Uganda Higher Education";
  return INSTITUTION_MAP[idOrName] || idOrName;
}

export function getProgrammeName(idOrName?: string): string {
  if (!idOrName) return "Academic Programme";
  return PROGRAMME_MAP[idOrName] || idOrName;
}

export { SEEDED_INSTITUTIONS, SEEDED_PROGRAMMES };
