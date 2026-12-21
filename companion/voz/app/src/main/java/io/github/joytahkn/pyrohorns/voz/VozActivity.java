package io.github.joytahkn.pyrohorns.voz;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Toast;

/** Abre el orbe de voz de PyroHorns (la misma pantalla del gesto de asistente) y se cierra al instante. */
public class VozActivity extends Activity {
  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    Intent orb = new Intent(Intent.ACTION_MAIN)
        .setComponent(new ComponentName("io.github.joytahkn.pyrohorns", "expo.modules.pyrohornsllama.PyroHornsAssistActivity"))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    try {
      startActivity(orb);
    } catch (Exception e) {
      Toast.makeText(this, "Instala PyroHorns para usar el orbe de voz.", Toast.LENGTH_LONG).show();
    }
    finish();
  }
}
