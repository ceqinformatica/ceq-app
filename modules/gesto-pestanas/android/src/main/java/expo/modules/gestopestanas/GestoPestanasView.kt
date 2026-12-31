package expo.modules.gestopestanas

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Matrix
import android.view.MotionEvent
import android.view.VelocityTracker
import android.view.View
import android.view.ViewGroup
import com.facebook.react.uimanager.events.NativeGestureUtil
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlin.math.abs
import kotlin.math.sign

/**
 * Las pestañas, para Android: decide en el momento, y no en JavaScript, si el dedo va de costado.
 *
 * Antes lo decidía JavaScript, que se entera un poco después: en un deslizamiento rápido la lista de
 * la pantalla ya se había quedado con el dedo con que se moviera 8 puntos para arriba o para abajo, y
 * el cambio de pestaña no llegaba nunca. Esta vista mira cada movimiento antes que la lista.
 */
class GestoPestanasView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onGesto by EventDispatcher()
  private val densidad = resources.displayMetrics.density

  private var dedo = MotionEvent.INVALID_POINTER_ID
  private var x0 = 0f
  private var y0 = 0f
  /** Desde dónde se cuenta el recorrido: el borde del umbral, para que lo que se ve no salte. */
  private var base = 0f
  private var tomado = false
  /** Este toque no es para las pestañas: empezó sobre algo que se desliza de costado, o hay dos dedos. */
  private var ajeno = false
  private var velocidad: VelocityTracker? = null

  // React Native ya calculó dónde va cada cosa: esta vista no acomoda nada.
  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), MeasureSpec.getSize(heightMeasureSpec))
  }
  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) = Unit

  override fun onInterceptTouchEvent(ev: MotionEvent): Boolean {
    mirar(ev)
    return tomado
  }

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(ev: MotionEvent): Boolean {
    if (!tomado) { mirar(ev); return true }
    velocidad?.addMovement(ev)
    when (ev.actionMasked) {
      MotionEvent.ACTION_MOVE -> avisar("mueve", ev)
      MotionEvent.ACTION_UP -> soltar(ev)
      MotionEvent.ACTION_CANCEL -> { avisar("cancela", ev); terminar(ev) }
      // Se levantó el dedo que manda y queda otro apoyado: vale como soltar.
      MotionEvent.ACTION_POINTER_UP -> if (ev.getPointerId(ev.actionIndex) == dedo) soltar(ev)
    }
    return true
  }

  private fun mirar(ev: MotionEvent) {
    when (ev.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        dedo = ev.getPointerId(0)
        x0 = ev.x
        y0 = ev.y
        tomado = false
        ajeno = seDeslizaDeCostado(this, ev.x, ev.y)
        velocidad?.recycle()
        velocidad = VelocityTracker.obtain().also { it.addMovement(ev) }
      }
      MotionEvent.ACTION_POINTER_DOWN -> ajeno = true
      // Solo con el dedo apoyado: al levantarlo, React Native ya abrió lo que se tocó, y serían las dos cosas.
      MotionEvent.ACTION_MOVE -> {
        if (tomado || ajeno) return
        velocidad?.addMovement(ev)
        val i = ev.findPointerIndex(dedo)
        if (i < 0) return
        val dx = ev.getX(i) - x0
        val dy = ev.getY(i) - y0
        if (abs(dx) < MINIMO * densidad || abs(dx) < abs(dy) * RAZON) return
        tomado = true
        base = x0 + sign(dx) * MINIMO * densidad
        parent?.requestDisallowInterceptTouchEvent(true)
        // Lo que se estaba tocando adentro (un botón, una fila) se suelta sin activarse.
        NativeGestureUtil.notifyNativeGestureStarted(this, ev)
        avisar("empieza", ev)
      }
      MotionEvent.ACTION_CANCEL -> { velocidad?.recycle(); velocidad = null }
    }
  }

  private fun soltar(ev: MotionEvent) {
    avisar("suelta", ev)
    terminar(ev)
  }

  private fun terminar(ev: MotionEvent) {
    NativeGestureUtil.notifyNativeGestureEnded(this, ev)
    velocidad?.recycle()
    velocidad = null
    // Lo que quede de este toque (otro dedo) ya no cuenta.
    tomado = false
    ajeno = true
  }

  /** En puntos y puntos por milisegundo. `total` y `vertical` son desde donde se apoyó el dedo. */
  private fun avisar(fase: String, ev: MotionEvent) {
    val i = ev.findPointerIndex(dedo)
    val x = if (i >= 0) ev.getX(i) else x0
    val y = if (i >= 0) ev.getY(i) else y0
    var vx = 0f
    if (fase == "suelta") velocidad?.let { it.computeCurrentVelocity(1); vx = it.getXVelocity(dedo) }
    onGesto(mapOf("fase" to fase, "dx" to (x - base) / densidad, "total" to (x - x0) / densidad, "vertical" to (y - y0) / densidad, "vx" to vx / densidad))
  }

  /** ¿Bajo el dedo hay algo que se desliza de costado (los días, los apuntes, el Diagrama)? Eso va primero. */
  private fun seDeslizaDeCostado(v: View, x: Float, y: Float): Boolean {
    if (v !== this) {
      if (v.getTag(com.facebook.react.R.id.view_tag_native_id) == ZONA) return true
      if (v.canScrollHorizontally(1) || v.canScrollHorizontally(-1)) return true
    }
    if (v !is ViewGroup) return false
    for (i in v.childCount - 1 downTo 0) {
      val hija = v.getChildAt(i)
      // Las pestañas que no se ven están una encima de otra, transparentes.
      if (hija.visibility != View.VISIBLE || hija.alpha == 0f) continue
      val p = floatArrayOf(x + v.scrollX - hija.left, y + v.scrollY - hija.top)
      if (!hija.matrix.isIdentity) {
        val alReves = Matrix()
        if (!hija.matrix.invert(alReves)) continue
        alReves.mapPoints(p)
      }
      if (p[0] < 0 || p[1] < 0 || p[0] >= hija.width || p[1] >= hija.height) continue
      if (seDeslizaDeCostado(hija, p[0], p[1])) return true
    }
    return false
  }

  private companion object {
    /** Los mismos de src/lib/deslizar-pestanas.ts (GESTO_PESTANAS: inicio y razon); una prueba controla que coincidan. */
    const val MINIMO = 10f
    const val RAZON = 1.2f
    const val ZONA = "zona-horizontal"
  }
}
