package expo.modules.pyrohornsllama

import android.content.Context
import android.content.Intent
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate

/**
 * El orbe fuera de la app (P40): una pantalla transparente sobre lo que se estaba viendo, sin permisos nuevos. La abren el
 * botón de ajustes rápidos, el acceso del icono y, si el teléfono lo permite, el gesto o botón de asistente.
 */
class PyroHornsAssistActivity : ReactActivity() {
  override fun getMainComponentName(): String = COMPONENT

  override fun createReactActivityDelegate(): ReactActivityDelegate = DefaultReactActivityDelegate(this, COMPONENT)

  companion object {
    /** El mismo nombre que registra `index.js`. */
    private const val COMPONENT = "PyroHornsAssistant"
    fun intent(context: Context): Intent = Intent(context, PyroHornsAssistActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
  }
}
