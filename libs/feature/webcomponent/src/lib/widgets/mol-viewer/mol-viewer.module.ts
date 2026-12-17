import { NgModule, Type } from '@angular/core'

import { IDynamicModule } from '@cisstech/nge/services'

import { MolViewerComponent } from './mol-viewer.component'

@NgModule({
  imports: [MolViewerComponent],
  exports: [MolViewerComponent],
})
export class MolViewerModule implements IDynamicModule {
  component: Type<unknown> = MolViewerComponent
}
