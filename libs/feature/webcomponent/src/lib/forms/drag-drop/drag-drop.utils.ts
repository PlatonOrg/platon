/**
 * Logique pure du glisser-déposer (sans Angular), partagée par le composant et ses tests.
 */

/** Ce que la logique de dépôt a besoin de connaître d'un composant `wc-drag-drop`. */
export interface DropSide {
  group: string
  content: string
  draggable: boolean
  multiple: boolean
  items: string[]
  maxItems: number
}

/** Modifications à appliquer à la source et à la destination après un dépôt. */
export interface DropPatch {
  src?: Partial<Pick<DropSide, 'content' | 'items'>>
  dst?: Partial<Pick<DropSide, 'content' | 'items'>>
}

const isMultiZone = (side: DropSide) => !side.draggable && !!side.multiple

const without = (items: string[], item: string) => {
  const index = items.indexOf(item)
  return index < 0 ? items.slice() : items.slice(0, index).concat(items.slice(index + 1))
}

/**
 * Calcule l'effet du dépôt de `src` sur `dst`.
 *
 * @param src Le composant d'où part le glisser.
 * @param dst Le composant qui reçoit le dépôt.
 * @param item Pour une source multiple, l'élément de la liste qui a été glissé.
 * @returns Les modifications à appliquer, ou `null` si le dépôt est refusé.
 */
export function computeDrop(src: DropSide, dst: DropSide, item?: string): DropPatch | null {
  if (src === dst) return null
  if ((src.group || '') !== (dst.group || '')) return null

  const srcItems = src.items || []
  const dstItems = dst.items || []

  // Valeur transportée par le glisser.
  let value: string
  if (src.draggable) {
    value = src.content
  } else if (isMultiZone(src)) {
    if (item == null || !srcItems.includes(item)) return null
    value = item
  } else {
    value = src.content
  }
  if (!value) return null

  // Retour vers un élément déplaçable : on vide la zone d'origine.
  if (dst.draggable) {
    if (src.draggable) return null
    if (isMultiZone(src)) return { src: { items: without(srcItems, value) } }
    if (src.content === dst.content) return { src: { content: '' } }
    return null
  }

  // Zone multiple : on ajoute l'élément (sans doublon, dans la limite maxItems).
  if (isMultiZone(dst)) {
    const patch: DropPatch = {}
    if (!dstItems.includes(value)) {
      if (dst.maxItems > 0 && dstItems.length >= dst.maxItems) return null
      patch.dst = { items: dstItems.concat([value]) }
    }
    if (isMultiZone(src)) {
      patch.src = { items: without(srcItems, value) }
    } else if (!src.draggable) {
      patch.src = { content: '' }
    }
    return patch.src || patch.dst ? patch : null
  }

  // Zone simple.
  if (isMultiZone(src)) {
    // l'élément quitte la liste ; l'ancien contenu de la zone y retourne
    let items = without(srcItems, value)
    if (dst.content && !items.includes(dst.content)) items = items.concat([dst.content])
    return { src: { items }, dst: { content: value } }
  }
  if (!src.draggable) {
    // entre deux zones simples, les contenus sont échangés : vers une zone vide, le contenu est déplacé
    return { src: { content: dst.content || '' }, dst: { content: value } }
  }
  // un élément déplaçable d'origine est copié : il peut remplir plusieurs zones
  return { dst: { content: value } }
}
