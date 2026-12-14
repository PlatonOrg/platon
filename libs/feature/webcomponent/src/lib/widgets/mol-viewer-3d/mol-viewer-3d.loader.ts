/** The 3Dmol module: its types only, the code is loaded on demand. */
export type Dmol = typeof import('3dmol')

let loading: Promise<Dmol> | undefined

/**
 * Loads 3Dmol (about 140 kB gzipped) the first time a view needs it: a dynamic import puts the library in its own
 * chunk, out of the main bundle and out of the chunk of the component.
 */
export function load3Dmol(): Promise<Dmol> {
  loading ??= import(/* webpackChunkName: "3dmol" */ '3dmol').catch((error) => {
    // a failed load (network) is tried again by the next view
    loading = undefined
    throw error
  })
  return loading
}
