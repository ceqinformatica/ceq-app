package expo.modules.temaalabrir

import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TemaAlAbrirModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TemaAlAbrir")

    AsyncFunction("anotar") { modo: String ->
      appContext.reactContext?.let { PrimeraImagen.anotar(it, appContext.currentActivity, modo) }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("sacarPrimeraImagen") {
      PrimeraImagen.sacarla()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("botonesDelCelular") { oscuro: Boolean ->
      appContext.currentActivity?.let { BotonesDelCelular.pintar(it.window, oscuro) }
    }.runOnQueue(Queues.MAIN)

    // Por si al anotarlo no había ninguna pantalla abierta: se repasa cada vez que la app vuelve al frente.
    OnActivityEntersForeground {
      appContext.currentActivity?.let { PrimeraImagen.repasar(it) }
    }
  }
}
