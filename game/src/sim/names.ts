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
// The British army of 1812 recruited across England, Scotland, Ireland and Wales
const EN_FIRST = ['John', 'William', 'Thomas', 'James', 'George', 'Richard', 'Henry', 'Robert', 'Edward', 'Charles',
  'Samuel', 'Joseph', 'Daniel', 'Patrick', 'Michael', 'Hugh', 'Andrew', 'Alexander', 'Duncan', 'David', 'Owen', 'Evan',
  'Benjamin', 'Isaac', 'Matthew', 'Peter', 'Francis', 'Timothy', 'Dennis', 'Archibald'];
const EN_LAST = ['Smith', 'Brown', 'Taylor', 'Wilson', 'Davies', 'Evans', 'Thomas', 'Johnson', 'Roberts', 'Walker',
  'Wright', 'Robinson', 'Thompson', 'White', 'Hughes', 'Edwards', 'Green', 'Hall', 'Wood', 'Harris', 'Lewis', 'Martin',
  'Jackson', 'Clarke', 'Turner', 'Hill', 'Scott', 'Cooper', 'Morris', 'Ward', 'Moore', 'King', 'Watson', 'Baker',
  'Harrison', 'Morgan', 'Young', 'Allen', 'Mitchell', 'Bell', 'Parker', 'Campbell', 'Stewart', 'MacDonald', 'Fraser',
  'Murray', 'Murphy', 'Kelly', 'O\'Brien', 'Byrne', 'Doyle', 'Gallagher', 'Sullivan', 'Price', 'Jenkins', 'Hopkins'];
const FR_FIRST = ['Jean', 'Pierre', 'Jacques', 'Louis', 'François', 'Nicolas', 'Antoine', 'Joseph', 'Michel', 'Étienne',
  'Claude', 'Charles', 'André', 'Henri', 'Guillaume', 'Paul', 'Jean-Baptiste', 'Honoré', 'Victor', 'Auguste', 'Mathieu',
  'Bernard', 'Denis', 'Gabriel', 'Hippolyte', 'Julien', 'Léon', 'Marcel', 'Philippe', 'Simon'];
const FR_LAST = ['Martin', 'Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand', 'Leroy', 'Moreau',
  'Simon', 'Laurent', 'Lefebvre', 'Michel', 'David', 'Bertrand', 'Roux', 'Vincent', 'Fournier', 'Morel', 'Girard',
  'Mercier', 'Dupont', 'Lambert', 'Bonnet', 'Legrand', 'Garnier', 'Faure', 'Rousseau', 'Blanc', 'Guérin', 'Muller',
  'Roussel', 'Perrin', 'Morin', 'Mathieu', 'Clément', 'Gauthier', 'Dumont', 'Fontaine', 'Chevalier', 'Robin', 'Masson',
  'Boyer', 'Lemaire', 'Caron', 'Brunet', 'Renard', 'Picard', 'Barbier', 'Arnaud', 'Giraud', 'Leclerc', 'Gaillard'];

export function soldierName(rng: Rng, culture: number): string {
  if (culture === 0) return rng.pick(PRAENOMINA) + ' ' + rng.pick(NOMINA);
  if (culture === 1) return rng.pick(GREEK) + ', son of ' + rng.pick(GREEK);
  if (culture === 2) return rng.pick(EN_FIRST) + ' ' + rng.pick(EN_LAST);
  return rng.pick(FR_FIRST) + ' ' + rng.pick(FR_LAST);
}

const MODERN_FIRST = new Set([...EN_FIRST, ...FR_FIRST]);
// How a comrade thinks of a man: praenomen for a Roman, own name for a Macedonian, surname for a redcoat or a fusilier
export function shortName(full: string): string {
  let n = full;
  for (let k = 0; k < 2; k++) n = n.replace(TITLE_RE, '');
  const w = n.split(',')[0].trim().split(' ');
  return w.length > 1 && MODERN_FIRST.has(w[0]) ? w[w.length - 1] : w[0];
}

export function greekCommander(rng: Rng): string { return rng.pick(GREEK); }
export function surname(rng: Rng, culture: number): string { return culture === 2 ? rng.pick(EN_LAST) : rng.pick(FR_LAST); }

export const ROMAN_ORD = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export function officerTitle(culture: number, cls: string): string {
  if (culture === 0) return cls === 'cav' ? 'Decurion' : cls === 'skirm' ? 'Leader' : cls === 'cmd' ? 'Consul' : 'Centurion';
  if (culture === 1) return cls === 'cav' ? 'Ilarch' : cls === 'pike' ? 'Taxiarch' : cls === 'cmd' ? 'Strategos' : 'Lochagos';
  if (culture === 2) return cls === 'cmd' ? 'General' : cls === 'light' ? 'Captain' : 'Major';
  return cls === 'cmd' ? 'Maréchal' : cls === 'cav' || cls === 'art' || cls === 'light' ? 'Capitaine' : 'Chef de bataillon';
}

export function standardTitle(culture: number, cls = ''): string {
  if (culture === 0) return 'Signifer';
  if (culture === 2) return cls === 'cav' ? 'Cornet' : 'Ensign';
  if (culture === 3) return cls === 'cav' ? 'Porte-étendard' : 'Porte-aigle';
  return 'Standard-bearer';
}

export function musicianTitle(culture: number, cls: string): string {
  if (culture === 2) return cls === 'cav' || cls === 'art' ? 'Trumpeter' : cls === 'light' ? 'Bugler' : 'Drummer';
  if (culture === 3) return cls === 'cav' || cls === 'art' ? 'Trompette' : cls === 'light' ? 'Cornet' : 'Tambour';
  return '';
}

// Who steps up when the officer falls
export function promoteTitle(culture: number, cls: string): string {
  if (culture === 0) return cls === 'cav' ? 'Decurion' : 'Optio';
  if (culture === 1) return 'File-leader';
  if (culture === 2) return cls === 'cav' || cls === 'art' ? 'Lieutenant' : 'Sergeant';
  return cls === 'cav' || cls === 'art' ? 'Lieutenant' : 'Sergent';
}

// Titles are stripped when a comrade thinks of a man by name
export const TITLE_RE = /^(Centurion|Signifer|Standard-bearer|Taxiarch|Lochagos|Decurion|Ilarch|Leader|Optio|File-leader|Major|Captain|Ensign|Cornet|Drummer|Trumpeter|Bugler|Sergeant|Lieutenant|Capitaine|Chef de bataillon|Porte-aigle|Porte-étendard|Tambour|Trompette|Cornet|Sergent|General|Maréchal|Consul|Strategos) /;
