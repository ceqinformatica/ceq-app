package expo.modules.temaalabrir

import android.os.Build
import android.view.View
import android.view.Window
import android.view.WindowInsetsController

/**
 * La barra de abajo de los celulares con tres botones (Atrás, Inicio, Recientes). React Native la pinta una sola vez,
 * al arrancar y según el celular: con la app en oscuro y el celular en claro quedaba una franja blanca abajo, también
 * en la pantalla de carga y en la de desbloqueo. Acá va con el modo que se está viendo.
 */
internal object BotonesDelCelular {
  @Suppress("DEPRECATION")
  fun pintar(ventana: Window, oscuro: Boolean) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val claros = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
      ventana.insetsController?.setSystemBarsAppearance(if (oscuro) 0 else claros, claros)
      return
    }
    // Android 7 no tiene botones oscuros: se queda con lo que puso React Native, que ahí es siempre la barra oscura.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val vista = ventana.decorView
    val claros = View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
    vista.systemUiVisibility = if (oscuro) vista.systemUiVisibility and claros.inv() else vista.systemUiVisibility or claros
    // Desde Android 10 el fondo lo pone el sistema según los botones. Antes, los mismos colores que usa React Native.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) ventana.navigationBarColor = if (oscuro) 0x801B1B1B.toInt() else 0xE6FFFFFF.toInt()
  }
}
