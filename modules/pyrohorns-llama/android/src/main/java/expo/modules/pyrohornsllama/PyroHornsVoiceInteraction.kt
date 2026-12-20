package expo.modules.pyrohornsllama

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.service.voice.VoiceInteractionService
import android.service.voice.VoiceInteractionSession
import android.service.voice.VoiceInteractionSessionService
import android.speech.RecognitionService
import android.speech.SpeechRecognizer

/**
 * PyroHorns como «Asistente digital» del teléfono (reemplazo de Celia, 2026-12-20). Con este servicio, Ajustes → Apps
 * predeterminadas → Asistente digital ofrece PyroHorns y el sistema lo llama con el botón de encendido mantenido o el gesto
 * de asistente. El sistema enlaza este servicio al arrancar y lo mantiene vivo mientras es el asistente elegido: por eso el
 * ahorro de batería no lo cierra como a una app normal. Solo abre el orbe (`PyroHornsAssistActivity`); no escucha nada.
 */
class PyroHornsVoiceInteractionService : VoiceInteractionService()

class PyroHornsVoiceSessionService : VoiceInteractionSessionService() {
  override fun onNewSession(args: Bundle?): VoiceInteractionSession = PyroHornsVoiceSession(this)
}

class PyroHornsVoiceSession(private val context: Context) : VoiceInteractionSession(context) {
  override fun onShow(args: Bundle?, showFlags: Int) {
    super.onShow(args, showFlags)
    // El orbe es una actividad propia (transparente); la sesión no dibuja nada y se cierra enseguida.
    context.startActivity(PyroHornsAssistActivity.intent(context).addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))
    hide()
  }
}

/** Android exige un reconocedor declarado junto al asistente. Este no reconoce: el dictado de la app es otro (sherpa/whisper). */
class PyroHornsRecognitionService : RecognitionService() {
  override fun onStartListening(recognizerIntent: Intent?, listener: Callback?) {
    listener?.error(SpeechRecognizer.ERROR_CLIENT)
  }

  override fun onCancel(listener: Callback?) {}

  override fun onStopListening(listener: Callback?) {}
}
