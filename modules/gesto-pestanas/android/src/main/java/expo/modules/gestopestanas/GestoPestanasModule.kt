package expo.modules.gestopestanas

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class GestoPestanasModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GestoPestanas")

    View(GestoPestanasView::class) {
      Events("onGesto")
    }
  }
}
