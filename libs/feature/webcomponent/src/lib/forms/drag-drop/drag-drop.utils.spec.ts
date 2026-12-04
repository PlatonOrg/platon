import { computeDrop, DropSide } from './drag-drop.utils'

const side = (patch: Partial<DropSide>): DropSide => ({
  group: '',
  content: '',
  draggable: false,
  multiple: false,
  items: [],
  maxItems: 0,
  ...patch,
})

describe('computeDrop', () => {
  const chat = side({ draggable: true, content: 'Le chat' })
  const oie = side({ draggable: true, content: "L'oie" })

  it('copie un élément déplaçable dans une zone simple', () => {
    expect(computeDrop(chat, side({}))).toEqual({ dst: { content: 'Le chat' } })
  })

  it("déplace le contenu d'une zone simple vers une zone simple vide", () => {
    expect(computeDrop(side({ content: 'A' }), side({}))).toEqual({ src: { content: '' }, dst: { content: 'A' } })
  })

  it('échange deux zones simples remplies', () => {
    const a = side({ content: 'A' })
    const b = side({ content: 'B' })
    expect(computeDrop(a, b)).toEqual({ src: { content: 'B' }, dst: { content: 'A' } })
  })

  it("vide une zone simple quand on la ramène sur l'élément d'origine", () => {
    expect(computeDrop(side({ content: 'Le chat' }), chat)).toEqual({ src: { content: '' } })
    expect(computeDrop(side({ content: 'Le chat' }), oie)).toBeNull()
  })

  it('refuse un dépôt entre groupes différents', () => {
    expect(computeDrop(side({ draggable: true, content: 'x', group: 'g1' }), side({ group: 'g2' }))).toBeNull()
  })

  it('ajoute dans une zone multiple, sans doublon', () => {
    const zone = side({ multiple: true, items: ['Le chien'] })
    expect(computeDrop(chat, zone)).toEqual({ dst: { items: ['Le chien', 'Le chat'] } })
    expect(computeDrop(chat, side({ multiple: true, items: ['Le chat'] }))).toBeNull()
  })

  it('respecte maxItems', () => {
    const zone = side({ multiple: true, items: ['a', 'b'], maxItems: 2 })
    expect(computeDrop(chat, zone)).toBeNull()
  })

  it("déplace un élément d'une zone multiple à une autre", () => {
    const from = side({ multiple: true, items: ['Le chat', "L'oie"] })
    const to = side({ multiple: true, items: [] })
    expect(computeDrop(from, to, 'Le chat')).toEqual({ src: { items: ["L'oie"] }, dst: { items: ['Le chat'] } })
  })

  it("déplacer un élément déjà présent à l'arrivée le retire seulement du départ", () => {
    const from = side({ multiple: true, items: ['Le chat'] })
    const to = side({ multiple: true, items: ['Le chat'] })
    expect(computeDrop(from, to, 'Le chat')).toEqual({ src: { items: [] } })
  })

  it("refuse un glisser d'une zone multiple sans élément identifié", () => {
    const from = side({ multiple: true, items: ['Le chat'] })
    expect(computeDrop(from, side({ multiple: true }))).toBeNull()
    expect(computeDrop(from, side({ multiple: true }), 'Inconnu')).toBeNull()
  })

  it("retire l'élément d'une zone multiple ramené sur un élément déplaçable", () => {
    const from = side({ multiple: true, items: ['Le chat', "L'oie"] })
    expect(computeDrop(from, chat, "L'oie")).toEqual({ src: { items: ['Le chat'] } })
  })

  it('une zone simple vidée vers une zone multiple déplace son contenu', () => {
    const from = side({ content: 'Le chat' })
    expect(computeDrop(from, side({ multiple: true }))).toEqual({
      src: { content: '' },
      dst: { items: ['Le chat'] },
    })
  })

  it("d'une zone multiple vers une zone simple remplie : l'ancien contenu rejoint la liste", () => {
    const from = side({ multiple: true, items: ['Le chat'] })
    const to = side({ content: "L'oie" })
    expect(computeDrop(from, to, 'Le chat')).toEqual({ src: { items: ["L'oie"] }, dst: { content: 'Le chat' } })
  })

  it('ignore un contenu vide', () => {
    expect(computeDrop(side({ draggable: true, content: '' }), side({}))).toBeNull()
  })
})
