import { ChangeDetectorRef, Injectable } from '@angular/core'
import { deepCopy, deepEqual } from '@cisstech/nge/utils'
import { WebComponentInstance } from './web-component'

@Injectable({ providedIn: 'root' })
export class WebComponentChangeDetectorService {
  /**
   * Suspends the change detection for `component`, invokes the given `action` then
   * call `onChangeState` hook of `component`.
   * @param component A webcomponent instance.
   * @param action function to invoke.
   */
  batch(component: WebComponentInstance, action: () => void) {
    const suspended = component.$__suspendChanges__$
    component.$__suspendChanges__$ = true

    action()

    if (component.onChangeState) {
      component.onChangeState()
    }

    if (!component.$__changeDetector__$) {
      component.$__changeDetector__$ = component.injector.get(ChangeDetectorRef)
    }

    component.$__changeDetector__$.detectChanges()
    component.$__suspendChanges__$ = suspended
  }

  /**
   * Suspends the change detection for `component`, invokes the given `action` then
   * call angular change detection to refresh the view of `component`.
   *
   * Note:
   *  The difference between this method and `batch` is that this one
   *  will not call `onChangeState` hook of the component.
   *
   * @param component A webcomponent instance.
   * @param action function to invoke.
   */
  // Async so that an error, even on the synchronous path, rejects the promise the callers catch.
  async ignore<T>(component: WebComponentInstance, action: () => T | Promise<T>): Promise<T> {
    // A synchronous action resumes the changes before returning, nested in whatever suspended them
    // around it (`onChangeState`, during which the component changes its own state). Overlapping
    // asynchronous actions share the flag: only the first saves it and only the last puts it back,
    // or a late one would leave the component suspended for good.
    const depth = component.$__ignoreDepth__$ ?? 0
    if (depth === 0) {
      component.$__suspendedBeforeIgnore__$ = component.$__suspendChanges__$
    }
    component.$__ignoreDepth__$ = depth + 1
    component.$__suspendChanges__$ = true

    const end = () => {
      component.$__ignoreDepth__$ = (component.$__ignoreDepth__$ ?? 1) - 1
      if (component.$__ignoreDepth__$ === 0) {
        component.$__suspendChanges__$ = component.$__suspendedBeforeIgnore__$
      }
    }
    const refresh = () => {
      if (!component.$__changeDetector__$) {
        component.$__changeDetector__$ = component.injector.get(ChangeDetectorRef)
      }
      component.$__changeDetector__$.detectChanges()
    }

    let result: T | Promise<T>
    try {
      result = action()
    } catch (error) {
      end()
      throw error
    }
    if (!(result instanceof Promise)) {
      try {
        refresh()
      } finally {
        end()
      }
      return result
    }
    return result.then(
      (value) => {
        try {
          refresh()
        } finally {
          end()
        }
        return value
      },
      (error: unknown) => {
        end()
        throw error
      }
    )
  }

  /**
   * Gets an array of the properties changed since the last change.
   * @param component A webcomponent instance.
   */
  changes(component: WebComponentInstance) {
    if (!component.$__stateCopy__$) {
      // first change.
      component.$__stateCopy__$ = deepCopy(component.$__state__$)
      return []
    }

    const changes: string[] = []
    const properties = new Set(Object.keys(component.$__state__$).concat(Object.keys(component.$__stateCopy__$)))
    properties.forEach((k) => {
      if (!deepEqual(component.$__state__$[k], component.$__stateCopy__$[k])) {
        changes.push(k)
      }
    })
    component.$__stateCopy__$ = deepCopy(component.$__state__$)
    return changes
  }
}
