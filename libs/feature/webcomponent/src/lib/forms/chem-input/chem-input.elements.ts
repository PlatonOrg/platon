/**
 * Symboles des 103 éléments de la table de WIMS (slib/chemistry/molecule, de H à Lr : les clés de
 * wims_atomic_masses.json), dans l'ordre des numéros atomiques. C'est l'ensemble que `clib.py` accepte
 * dans le grader : le composant valide la saisie avec la même table, pour ne jamais accepter ce que le
 * grader refuse (ni l'inverse).
 */
export const CHEMICAL_ELEMENTS: ReadonlySet<string> = new Set(
  (
    'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr ' +
    'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb ' +
    'Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr'
  ).split(' ')
)
