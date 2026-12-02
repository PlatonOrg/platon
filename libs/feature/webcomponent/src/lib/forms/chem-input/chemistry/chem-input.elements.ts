/**
 * Symbols of the 103 elements in the WIMS table (slib/chemistry/molecule, from H to Lr: the keys of
 * wims_atomic_masses.json), in atomic number order. This is the set accepted by `clib.py`
 * in the grader: the component validates input using the same table so it never accepts what the
 * grader rejects (nor vice versa).
 */
export const CHEMICAL_ELEMENTS: ReadonlySet<string> = new Set(
  (
    'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr ' +
    'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb ' +
    'Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr'
  ).split(' ')
)
