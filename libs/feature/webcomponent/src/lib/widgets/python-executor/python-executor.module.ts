import { NgModule, Type } from '@angular/core'
import { IDynamicModule } from '@cisstech/nge/services'

import { PythonExecutorComponent } from './python-executor.component'

@NgModule({
  imports: [PythonExecutorComponent],
  exports: [PythonExecutorComponent],
})
export class PythonExecutorModule implements IDynamicModule {
  component: Type<unknown> = PythonExecutorComponent
}
