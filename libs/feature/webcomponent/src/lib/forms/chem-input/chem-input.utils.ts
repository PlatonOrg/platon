/**
 * Logique pure (sans Angular) de `wc-chem-input` : analyse, validation et aperçu d'une formule ou d'une
 * équation chimique pendant la frappe.
 *
 * Même grammaire que `clib.py`, la bibliothèque de chimie des graders (voir ce fichier pour la
 * justification de chaque règle, recalée sur le source de `chemeq` : chemeq.cc/.y/.l). Ce module ne sert
 * qu'au retour immédiat à l'élève, sans aller-retour serveur : `clib.py` reste la seule source de vérité
 * pour la note. Toute divergence entre les deux est un bug : `chem-input.utils.spec.ts` rejoue les cas
 * calculés par `clib.py` (`chem-input.parity-cases.ts`).
 */

export * from './chemistry/chem-input.types'
export * from './chemistry/chem-input.errors'

export * from './chemistry/chem-input.parser'
export * from './chemistry/chem-input.validator'
export * from './chemistry/chem-input.renderer'
