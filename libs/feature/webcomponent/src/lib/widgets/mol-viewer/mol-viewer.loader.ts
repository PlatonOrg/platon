import { loadOnce } from '../../shared/utils/load-once'

/** The 3Dmol module: its types only, the code is loaded on demand. */
export type Dmol = typeof import('3dmol')

/**
 * Loads 3Dmol (about 150 kB gzipped) the first time a view needs it: a dynamic import puts the library in its own
 * chunk, out of the main bundle and out of the chunk of the component.
 */
export const load3Dmol = loadOnce((): Promise<Dmol> => import(/* webpackChunkName: "3dmol" */ '3dmol'))
