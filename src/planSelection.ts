// Preserve the SVG paint order, skipping the transparent drag layer of a selected area.
export function planLayers(x:number,y:number) {
  const ids = new Set<string>()
  for (const el of document.elementsFromPoint(x,y)) {
    const attrs = el.closest<SVGElement>('[data-object],[data-wardrobe],[data-decor],[data-protrusion],[data-area],.sofa')?.dataset
    if (attrs) ids.add(attrs.object ?? attrs.wardrobe ?? attrs.decor ?? attrs.protrusion ?? attrs.area ?? 'couch')
  }
  return [...ids]
}

export function nextLayer(x:number,y:number,selected:string|null) {
  const layers=planLayers(x,y)
  return layers[selected?layers.indexOf(selected)+1:0]??layers[0]
}
