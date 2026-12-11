/** The OpenChemLib module: its types only, the code is loaded on demand. */
export type OpenChemLib = typeof import('openchemlib')

let loading: Promise<OpenChemLib> | undefined

/**
 * Loads OpenChemLib (about 340 kB gzipped) the first time an editor needs it: a dynamic import puts the library
 * in its own chunk, out of the main bundle and out of the chunk of the component.
 */
export function loadOpenChemLib(): Promise<OpenChemLib> {
  loading ??= import(/* webpackChunkName: "openchemlib" */ 'openchemlib').catch((error) => {
    // a failed load (network) is tried again by the next editor
    loading = undefined
    throw error
  })
  return loading
}
