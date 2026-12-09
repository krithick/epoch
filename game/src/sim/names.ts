// Period-appropriate names so every soldier in the Mind Inspector is a person.
import { Rng } from './rng';

const PRAENOMINA = ['Gaius', 'Lucius', 'Marcus', 'Publius', 'Quintus', 'Titus', 'Gnaeus', 'Aulus', 'Decimus',
  'Sextus', 'Servius', 'Spurius', 'Tiberius', 'Manius', 'Numerius', 'Appius', 'Kaeso', 'Vibius'];
const NOMINA = ['Julius', 'Cornelius', 'Fabius', 'Valerius', 'Aemilius', 'Claudius', 'Junius', 'Licinius',
  'Sempronius', 'Antonius', 'Caecilius', 'Domitius', 'Flavius', 'Horatius', 'Livius', 'Marius', 'Octavius',
  'Petronius', 'Sulpicius', 'Terentius', 'Tullius', 'Vettius', 'Atilius', 'Minucius', 'Papirius', 'Furius'];
const GREEK = ['Alexandros', 'Philippos', 'Perdikkas', 'Antigonos', 'Kleitos', 'Krateros', 'Ptolemaios',
  'Seleukos', 'Lysimachos', 'Nikanor', 'Menandros', 'Demetrios', 'Parmenion', 'Philotas', 'Koinos', 'Meleagros',
  'Amyntas', 'Attalos', 'Polyperchon', 'Leonnatos', 'Peukestas', 'Neoptolemos', 'Arrhidaios', 'Kassandros',
  'Iolaos', 'Pausanias', 'Archelaos', 'Herakleides', 'Sopatros', 'Theodotos', 'Dropides', 'Balakros'];

export function soldierName(rng: Rng, culture: number): string {
  if (culture === 0) return rng.pick(PRAENOMINA) + ' ' + rng.pick(NOMINA);
  return rng.pick(GREEK) + ', son of ' + rng.pick(GREEK);
}

export function shortName(full: string): string {
  return full.split(',')[0].split(' ')[0];
}

export function greekCommander(rng: Rng): string { return rng.pick(GREEK); }

export const ROMAN_ORD = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export function officerTitle(culture: number, cls: string): string {
  if (culture === 0) return cls === 'cav' ? 'Decurion' : cls === 'skirm' ? 'Leader' : cls === 'cmd' ? 'Consul' : 'Centurion';
  return cls === 'cav' ? 'Ilarch' : cls === 'pike' ? 'Taxiarch' : cls === 'cmd' ? 'Strategos' : 'Lochagos';
}

export function standardTitle(culture: number): string { return culture === 0 ? 'Signifer' : 'Standard-bearer'; }
