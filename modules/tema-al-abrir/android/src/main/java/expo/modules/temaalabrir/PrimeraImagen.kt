package expo.modules.temaalabrir

import android.annotation.SuppressLint
import android.annotation.TargetApi
import android.app.Activity
import android.content.Context
import android.content.res.Resources
import android.os.Build
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.view.animation.AccelerateInterpolator
import java.lang.ref.WeakReference

/**
 * La primera imagen de la app, la que pinta Android antes de que la app corra.
 *
 * Desde Android 12 se le puede dejar dicho con qué tema pintarla la próxima vez (`setSplashScreenTheme`), y el sistema
 * lo recuerda. Sin nada dicho usa el del manifiesto, que es el claro: así sale recién instalada.
 *
 * En Android 11 o menos esa imagen sale siempre del manifiesto y no se puede cambiar. Ahí se la apaga
 * (`windowDisablePreview`, en plugins/tema-al-abrir.js) y la pone la propia app apenas arranca, con [ponerla].
 */
object PrimeraImagen {
  private const val GUARDADO = "ceq_tema_al_abrir"
  private const val CLAVE = "modo"
  private var pendiente = false
  private var puesta: WeakReference<View>? = null

  fun anotar(contexto: Context, pantalla: Activity?, modo: String) {
    contexto.getSharedPreferences(GUARDADO, Context.MODE_PRIVATE).edit().putString(CLAVE, modo).apply()
    pendiente = true
    pantalla?.let { repasar(it) }
  }

  fun repasar(pantalla: Activity) {
    if (!pendiente) return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) decirleAlSistema(pantalla)
    pendiente = false
  }

  @TargetApi(Build.VERSION_CODES.S)
  private fun decirleAlSistema(pantalla: Activity) {
    val tema = when (modo(pantalla)) {
      "oscuro" -> recurso(pantalla, "Theme.App.SplashScreen.Oscuro", "style")
      "sistema" -> recurso(pantalla, "Theme.App.SplashScreen.Sistema", "style")
      else -> Resources.ID_NULL
    }
    try {
      pantalla.splashScreen.setSplashScreenTheme(tema)
    } catch (e: RuntimeException) {
      // Algún fabricante que no lo tenga: la primera imagen sale clara y la app sigue.
      Log.w("TemaAlAbrir", "No se pudo elegir la primera imagen", e)
    }
  }

  /** Solo Android 11 o menos, desde MainActivity y antes de `super.onCreate`. */
  @JvmStatic
  fun ponerla(pantalla: Activity) {
    pantalla.setTheme(recurso(pantalla, "AppTheme", "style"))
    val fondo = when (modo(pantalla)) {
      "oscuro" -> "carga_oscura"
      "sistema" -> "carga_sistema"
      else -> "carga_clara"
    }
    val imagen = recurso(pantalla, fondo, "drawable")
    pantalla.window.setBackgroundDrawableResource(imagen)
    // Además, encima de todo hasta que la app avise: si no, el logo se iría y volvería mientras la app lo dibuja.
    val tapa = View(pantalla).apply { setBackgroundResource(imagen) }
    (pantalla.window.decorView as ViewGroup).addView(tapa, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    puesta = WeakReference(tapa)
  }

  /** La app ya se ve debajo. Se funde igual que la de Android 12 en adelante (expo-splash-screen). */
  fun sacarla() {
    val tapa = puesta?.get() ?: return
    puesta = null
    tapa.animate().alpha(0f).setDuration(400).setInterpolator(AccelerateInterpolator())
      .withEndAction { (tapa.parent as? ViewGroup)?.removeView(tapa) }.start()
  }

  private fun modo(contexto: Context): String? =
    contexto.getSharedPreferences(GUARDADO, Context.MODE_PRIVATE).getString(CLAVE, null)

  /** Los temas y las imágenes son de la app (los escribe el plugin), no de este módulo: se los busca por nombre. */
  @SuppressLint("DiscouragedApi")
  private fun recurso(contexto: Context, nombre: String, tipo: String): Int =
    contexto.resources.getIdentifier(nombre, tipo, contexto.packageName)
}
