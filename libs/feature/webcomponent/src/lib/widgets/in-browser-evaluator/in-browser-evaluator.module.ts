import { NgModule, Type } from '@angular/core'
import { IDynamicModule } from '@cisstech/nge/services'

import { InBrowserEvaluatorComponent } from './in-browser-evaluator.component'

@NgModule({
  imports: [InBrowserEvaluatorComponent],
  exports: [InBrowserEvaluatorComponent],
})
export class InBrowserEvaluatorModule implements IDynamicModule {
  component: Type<unknown> = InBrowserEvaluatorComponent
}
