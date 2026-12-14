import { NgModule, Type } from '@angular/core'

import { IDynamicModule } from '@cisstech/nge/services'

import { MolViewer3dComponent } from './mol-viewer-3d.component'

@NgModule({
  imports: [MolViewer3dComponent],
  exports: [MolViewer3dComponent],
})
export class MolViewer3dModule implements IDynamicModule {
  component: Type<unknown> = MolViewer3dComponent
}
