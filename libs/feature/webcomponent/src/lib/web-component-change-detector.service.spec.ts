import { ChangeDetectorRef, Injector } from '@angular/core'
import { WebComponentChangeDetectorService } from './web-component-change-detector.service'
import { WebComponentInstance } from './web-component'

const componentOf = (
  injector = { get: () => ({ detectChanges: jest.fn() } as unknown as ChangeDetectorRef) } as unknown as Injector
): WebComponentInstance =>
  ({
    state: {},
    injector,
    $__suspendChanges__$: false,
  } as WebComponentInstance)

describe('WebComponentChangeDetectorService', () => {
  const service = new WebComponentChangeDetectorService()

  it('suspends the changes while the action runs, then resumes them', async () => {
    const component = componentOf()
    let during: boolean | undefined

    await service.ignore(component, () => {
      during = component.$__suspendChanges__$
    })

    expect(during).toBe(true)
    expect(component.$__suspendChanges__$).toBe(false)
  })

  it('resumes the changes once two overlapping actions are over', async () => {
    const component = componentOf()

    await Promise.all([service.ignore(component, () => undefined), service.ignore(component, () => undefined)])

    expect(component.$__suspendChanges__$).toBe(false)
  })

  it('resumes the changes once two overlapping asynchronous actions are over, whatever their order', async () => {
    const component = componentOf()
    let endFirst!: () => void
    const first = service.ignore(component, () => new Promise<void>((resolve) => (endFirst = resolve)))
    const second = service.ignore(component, () => Promise.resolve())

    await second
    expect(component.$__suspendChanges__$).toBe(true)
    endFirst()
    await first

    expect(component.$__suspendChanges__$).toBe(false)
  })

  it('keeps the changes suspended when they were before', async () => {
    const component = componentOf()
    component.$__suspendChanges__$ = true

    await Promise.all([service.ignore(component, () => undefined), service.ignore(component, () => undefined)])

    expect(component.$__suspendChanges__$).toBe(true)
  })

  it('leaves the flag to the section that suspended it around a synchronous action', async () => {
    const component = componentOf()

    // As `detectChanges` does around `onChangeState`, during which the component changes its own state.
    component.$__suspendChanges__$ = true
    const ignored = service.ignore(component, () => undefined)
    component.$__suspendChanges__$ = false
    await ignored

    expect(component.$__suspendChanges__$).toBe(false)
  })

  it('resumes the changes when the action fails', async () => {
    const component = componentOf()

    await expect(
      service.ignore(component, () => {
        throw new Error('failed')
      })
    ).rejects.toThrow('failed')

    expect(component.$__suspendChanges__$).toBe(false)
  })

  it('rejects, and resumes the changes, when the view cannot be refreshed', async () => {
    const component = componentOf({
      get: () => {
        throw new Error('destroyed')
      },
    } as unknown as Injector)

    let ignored: Promise<void> | undefined
    expect(() => (ignored = service.ignore(component, () => undefined))).not.toThrow()

    await expect(ignored).rejects.toThrow('destroyed')
    expect(component.$__suspendChanges__$).toBe(false)
  })
})
