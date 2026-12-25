package com.zhisheng.zsb;

import android.speech.tts.TextToSpeech;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

/**
 * Small local TTS bridge for the English word card. It uses Android's built-in
 * TextToSpeech engine; no network request or audio asset is involved.
 */
@CapacitorPlugin(name = "WordSpeech")
public class WordSpeechPlugin extends Plugin implements TextToSpeech.OnInitListener {
    private TextToSpeech tts;
    private boolean ready = false;
    private String pendingText;
    private String pendingAccent;

    @Override
    public void load() {
        tts = new TextToSpeech(getContext(), this);
    }

    @Override
    public void onInit(int status) {
        if (status != TextToSpeech.SUCCESS) return;
        ready = true;
        if (pendingText != null) {
            String text = pendingText;
            String accent = pendingAccent;
            pendingText = null;
            speakNow(text, accent);
        }
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        String accent = call.getString("accent", "us");
        if (text == null || text.length() == 0 || text.length() > 64) {
            call.reject("invalid text");
            return;
        }
        if (!ready) {
            pendingText = text;
            pendingAccent = accent;
            call.resolve();
            return;
        }
        speakNow(text, accent);
        call.resolve();
    }

    private void speakNow(String text, String accent) {
        Locale locale = "uk".equals(accent) ? Locale.UK : Locale.US;
        int result = tts.setLanguage(locale);
        if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
            // The device may have only one English voice; still make the word
            // audible rather than silently failing.
            tts.setLanguage(Locale.US);
        }
        tts.setSpeechRate(0.85f);
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "zhisheng-word");
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            tts.stop();
            tts.shutdown();
        }
        super.handleOnDestroy();
    }
}
