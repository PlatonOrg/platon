/** The 3Dmol module: its types only, the code is loaded on demand. */
export type Dmol = typeof import('3dmol')

/**
 * Loads 3Dmol (about 150 kB gzipped) the first time a view needs it: a dynamic import puts the library in its own
 * chunk, out of the main bundle and out of the chunk of the component. The bundler
 * keeps a loaded chunk, and tries a failed one again: the next calls download nothing.
 */
export function load3Dmol(): Promise<Dmol> {
  return import(/* webpackChunkName: "3dmol" */ '3dmol')
}
