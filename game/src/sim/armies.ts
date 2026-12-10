// Orders of battle: which units each army brings and where its general deploys them.
// Lateral offsets are metres to the army's right of the centre; depth is metres behind the front line.
import * as D from './data';
import { Rng } from './rng';
import { greekCommander, surname, ROMAN_ORD } from './names';

export interface Deploy { k: string; lat: number; dep: number; role: number; name: string; form?: number }

export function armyFor(culture: number, nameRng: Rng): Deploy[] {
  const out: Deploy[] = [];
  const add = (k: string, lat: number, dep: number, role: number, name: string, form?: number) => out.push({ k, lat, dep, role, name, form });
  const used = new Set<string>();
  const unique = (f: () => string) => { let n = f(); for (let k = 0; k < 12 && used.has(n); k++) n = f(); used.add(n); return n; };

  if (culture === 0) {
    // the manipular legion: velites in front, then hastati, principes and triarii, with gaps between maniples
    [-44, 0, 44].forEach((l, k) => add('velites', l, -26, D.ROLE_SCREEN, `Velites ${ROMAN_ORD[k]}`));
    [-66, -22, 22, 66].forEach((l, k) => add('hastati', l, 0, D.ROLE_LINE1, `Hastati ${ROMAN_ORD[k]}`));
    [-66, -22, 22, 66].forEach((l, k) => add('principes', l, 32, D.ROLE_LINE2, `Principes ${ROMAN_ORD[k]}`));
    [-44, 0, 44].forEach((l, k) => add('triarii', l, 64, D.ROLE_RESERVE, `Triarii ${ROMAN_ORD[k]}`));
    add('equites', -110, 8, D.ROLE_WING_L, 'Equites, left');
    add('socii', -136, 12, D.ROLE_WING_L, 'Allied horse, left');
    add('equites', 112, 8, D.ROLE_WING_R, 'Equites, right');
    add('rgeneral', 0, 92, D.ROLE_CMD, 'The consul');
  } else if (culture === 1) {
    const cmdr = () => unique(() => greekCommander(nameRng));
    [-36, -18, 0, 18].forEach(l => add('phalangites', l + 9, 0, D.ROLE_LINE1, `Taxis of ${cmdr()}`));
    add('hypaspists', 54, 0, D.ROLE_LINE1, 'Hypaspists, right');
    add('hypaspists', -54, 0, D.ROLE_LINE1, 'Hypaspists, left');
    add('peltasts', 62, -24, D.ROLE_SCREEN, 'Thracian peltasts, right');
    add('peltasts', -62, -24, D.ROLE_SCREEN, 'Thracian peltasts, left');
    add('archers', 22, -20, D.ROLE_SCREEN, 'Cretan archers, right');
    add('archers', -22, -20, D.ROLE_SCREEN, 'Cretan archers, left');
    add('companions', 88, 6, D.ROLE_WING_R, 'Companions, royal ile');
    add('companions', 112, 12, D.ROLE_WING_R, 'Companions, second ile');
    add('thessalians', -92, 6, D.ROLE_WING_L, 'Thessalian horse');
    add('mgeneral', 0, 58, D.ROLE_CMD, 'The strategos');
  } else if (culture === 2) {
    // Wellington's way: a line of two-deep battalions with guns in the intervals, riflemen out in front,
    // the Guards held back in the centre and the cavalry behind the flanks
    const bty = () => unique(() => `${surname(nameRng, 2)}'s battery`);
    add('rifles', -64, -28, D.ROLE_SCREEN, '95th Rifles, left company');
    add('rifles', 64, -28, D.ROLE_SCREEN, '95th Rifles, right company');
    add('redcoats', -126, 0, D.ROLE_LINE1, '27th Foot', D.F_LINE);
    add('redcoats', -52, 0, D.ROLE_LINE1, '28th Foot', D.F_LINE);
    add('redcoats', 0, 0, D.ROLE_LINE1, '42nd Highlanders', D.F_LINE);
    add('redcoats', 52, 0, D.ROLE_LINE1, '44th Foot', D.F_LINE);
    add('redcoats', 126, 0, D.ROLE_LINE1, '69th Foot', D.F_LINE);
    add('rartillery', -89, -2, D.ROLE_GUNS, bty());
    add('rartillery', 89, -2, D.ROLE_GUNS, bty());
    add('guards', 0, 34, D.ROLE_RESERVE, '1st Foot Guards', D.F_LINE);
    add('hdragoons', -158, 20, D.ROLE_WING_L, 'Royal Dragoons');
    add('hdragoons', -186, 28, D.ROLE_WING_L, 'Scots Greys');
    add('ldragoons', 158, 20, D.ROLE_WING_R, '12th Light Dragoons');
    add('ldragoons', 186, 28, D.ROLE_WING_R, '16th Light Dragoons');
    add('bgeneral', 0, 62, D.ROLE_CMD, 'The general');
  } else if (culture === 4) {
    // the English way of the Hundred Years War: three battles of dismounted men-at-arms, archers behind
    // stakes on the flanks and in the gaps, billmen behind, a few mounted men kept for the pursuit
    add('longbow', -128, -6, D.ROLE_SCREEN, 'Archers of Cheshire');
    add('longbow', -97, -4, D.ROLE_SCREEN, 'Archers of Lancashire');
    add('longbow', -25, -4, D.ROLE_SCREEN, 'Welsh archers');
    add('longbow', 25, -4, D.ROLE_SCREEN, 'Archers of Kent');
    add('longbow', 97, -4, D.ROLE_SCREEN, 'Archers of Derbyshire');
    add('longbow', 128, -6, D.ROLE_SCREEN, 'Archers of Norfolk');
    add('emenatarms', -54, 0, D.ROLE_LINE1, 'The vanguard');
    add('emenatarms', 0, 0, D.ROLE_LINE1, 'The king\'s battle');
    add('emenatarms', 54, 0, D.ROLE_LINE1, 'The rearguard');
    add('billmen', -30, 30, D.ROLE_RESERVE, 'Billmen of London');
    add('billmen', 30, 30, D.ROLE_RESERVE, 'Billmen of Devon');
    add('eknights', -168, 24, D.ROLE_WING_L, 'Household knights');
    add('hobilars', 168, 24, D.ROLE_WING_R, 'Hobilars of the March');
    add('eking', 0, 58, D.ROLE_CMD, 'The king');
  } else if (culture === 5) {
    // the French way: crossbowmen in front, a great vanguard of men-at-arms on foot, a second battle
    // behind it, and the mounted knights on both wings to ride down the archers
    add('crossbows', -90, -24, D.ROLE_SCREEN, 'Crossbowmen of Genoa');
    add('crossbows', -30, -24, D.ROLE_SCREEN, 'Crossbowmen of Savona');
    add('crossbows', 30, -24, D.ROLE_SCREEN, 'Crossbowmen of Paris');
    add('crossbows', 90, -24, D.ROLE_SCREEN, 'Crossbowmen of Picardy');
    add('fmenatarms', -66, 0, D.ROLE_LINE1, 'Banner of Coucy');
    add('fmenatarms', -22, 0, D.ROLE_LINE1, 'Banner of Montfort');
    add('fmenatarms', 22, 0, D.ROLE_LINE1, 'Banner of Craon');
    add('fmenatarms', 66, 0, D.ROLE_LINE1, 'Banner of Rambures');
    add('fmenatarms', -44, 34, D.ROLE_LINE2, 'Banner of Bourbon');
    add('fmenatarms', 44, 34, D.ROLE_LINE2, 'Banner of Alençon');
    add('sergeants', 0, 64, D.ROLE_RESERVE, 'Spearmen of Rouen');
    add('chevaliers', -118, 8, D.ROLE_WING_L, 'Chevaliers of Berry');
    add('chevaliers', -146, 14, D.ROLE_WING_L, 'Chevaliers of Anjou');
    add('chevaliers', 118, 8, D.ROLE_WING_R, 'Chevaliers of Brittany');
    add('chevaliers', 146, 14, D.ROLE_WING_R, 'Chevaliers of Champagne');
    add('fconstable', 0, 88, D.ROLE_CMD, 'The constable');
  } else {
    // Napoleon's way: a grand battery in the centre, voltigeurs ahead, battalions in attack columns,
    // cuirassiers and lancers on the wings and the Old Guard in reserve
    const bty = () => unique(() => `Batterie ${surname(nameRng, 3)}`);
    add('voltigeurs', -76, -26, D.ROLE_SCREEN, 'Voltigeurs of the 45e');
    add('voltigeurs', 76, -26, D.ROLE_SCREEN, 'Voltigeurs of the 105e');
    add('fartillery', -24, -4, D.ROLE_GUNS, bty());
    add('fartillery', 24, -4, D.ROLE_GUNS, bty());
    add('ligne', -122, 6, D.ROLE_LINE1, '45e de Ligne', D.F_COLUMN);
    add('ligne', -72, 6, D.ROLE_LINE1, '28e de Ligne', D.F_COLUMN);
    add('ligne', 0, 24, D.ROLE_LINE1, '105e de Ligne', D.F_COLUMN);
    add('ligne', 72, 6, D.ROLE_LINE1, '54e de Ligne', D.F_COLUMN);
    add('ligne', 122, 6, D.ROLE_LINE1, '55e de Ligne', D.F_COLUMN);
    add('oldguard', 0, 46, D.ROLE_RESERVE, '1er Grenadiers de la Garde', D.F_COLUMN);
    add('cuirassiers', -158, 20, D.ROLE_WING_L, '5e Cuirassiers');
    add('cuirassiers', -186, 28, D.ROLE_WING_L, '10e Cuirassiers');
    add('lancers', 158, 20, D.ROLE_WING_R, '2e Lanciers');
    add('lancers', 186, 28, D.ROLE_WING_R, '5e Lanciers');
    add('fgeneral', 0, 64, D.ROLE_CMD, 'The marshal');
  }
  return out;
}
