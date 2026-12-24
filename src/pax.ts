// The complete range is only needed by the wardrobe picker and plans using it.
type Catalog = typeof import('./paxCatalog')
export let pax:Catalog | undefined

export async function loadPax() {
  return pax ??= await import('./paxCatalog')
}
