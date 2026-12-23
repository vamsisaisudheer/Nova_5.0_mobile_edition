package com.nova.assistant;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.widget.*;
import java.util.ArrayList;

/* Gemini-style bar shown over the current app by the system assistant gesture. */
public class NovaAssistActivity extends Activity {
    private SpeechRecognizer rec;
    private EditText input;
    private LinearLayout panel;
    private TextView reply;
    private final android.os.Handler handler = new android.os.Handler();
    private String last = "";
    private int stable, polls;

    private final Runnable poll = new Runnable() {
        public void run() {
            if (MainActivity.self == null || ++polls > 170) return;
            MainActivity.self.eval("window.__novaPoll()", json -> {
                if (isFinishing()) return;
                try {
                    org.json.JSONObject o = new org.json.JSONObject(json);
                    String t = o.getString("t");
                    if (t.length() > 0) { reply.setText(t); reply.setVisibility(View.VISIBLE); }
                    stable = t.length() > 0 && t.equals(last) && !o.getBoolean("busy") ? stable + 1 : 0;
                    last = t;
                } catch (Exception e) {}
                if (stable >= 4) listen();
                else handler.postDelayed(this, 700);
            });
        }
    };

    private int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density); }

    private GradientDrawable round(int color, int radius) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(radius));
        return g;
    }

    private TextView button(String label, View.OnClickListener l) {
        TextView t = new TextView(this);
        t.setText(label);
        t.setTextColor(Color.WHITE);
        t.setTextSize(15);
        t.setPadding(dp(14), dp(12), dp(14), dp(12));
        t.setOnClickListener(l);
        return t;
    }

    @Override
    public void onCreate(Bundle b) {
        super.onCreate(b);
        FrameLayout root = new FrameLayout(this);
        root.setFitsSystemWindows(true);
        root.setOnClickListener(v -> finish());

        panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setClickable(true);
        panel.setPadding(dp(12), dp(8), dp(12), dp(16));

        TextView screen = button("స్క్రీన్ గురించి అడుగు", v -> send("స్క్రీన్‌లో ఏముందో చెప్పు"));
        screen.setBackground(round(0xEE26272B, 24));
        panel.addView(screen, new LinearLayout.LayoutParams(-2, -2));

        reply = new TextView(this);
        reply.setTextColor(Color.WHITE);
        reply.setTextSize(16);
        reply.setMaxLines(9);
        reply.setMovementMethod(new android.text.method.ScrollingMovementMethod());
        reply.setPadding(dp(18), dp(14), dp(18), dp(14));
        reply.setBackground(round(0xF21B1C20, 24));
        reply.setVisibility(View.GONE);
        LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(-1, -2);
        rp.topMargin = dp(10);
        panel.addView(reply, rp);

        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackground(round(0xF21B1C20, 32));

        GradientDrawable glow = new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,
                new int[]{0xFF4DD0E1, 0xFF5B8DEF, 0xFFB388FF});
        glow.setCornerRadius(dp(34));
        FrameLayout border = new FrameLayout(this);
        border.setBackground(glow);
        border.setPadding(dp(2), dp(2), dp(2), dp(2));
        border.addView(bar);

        input = new EditText(this);
        input.setHint("Ask Nova");
        input.setTextColor(Color.WHITE);
        input.setHintTextColor(0xFFAAAAAA);
        input.setBackground(null);
        input.setSingleLine(true);
        input.setImeOptions(EditorInfo.IME_ACTION_SEND);
        input.setOnEditorActionListener((v, a, e) -> { send(input.getText().toString()); return true; });
        input.setPadding(dp(20), dp(16), dp(8), dp(16));
        bar.addView(input, new LinearLayout.LayoutParams(0, -2, 1));
        bar.addView(button("🎤", v -> listen()));
        bar.addView(button("➤", v -> send(input.getText().toString())));

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(10);
        panel.addView(border, lp);
        root.addView(panel, new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM));
        setContentView(root);

        panel.setTranslationY(dp(200));
        panel.animate().translationY(0).setDuration(220).start();

        if (NovaWakeService.inst != null) NovaWakeService.inst.setPaused(true);
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) listen();
        else requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, 1);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) listen();
    }

    private void listen() {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { input.setHint("Type your command"); return; }
        handler.removeCallbacksAndMessages(null);
        if (rec != null) rec.destroy();
        rec = SpeechRecognizer.createSpeechRecognizer(this);
        rec.setRecognitionListener(new RecognitionListener() {
            public void onReadyForSpeech(Bundle b) { input.setHint("Listening…"); }
            public void onRmsChanged(float db) { panel.setScaleX(1f + Math.max(0, db) / 500f); }
            public void onPartialResults(Bundle b) { String s = first(b); if (s != null) input.setText(s); }
            public void onResults(Bundle b) { String s = first(b); if (s != null) send(s); }
            public void onError(int e) { input.setHint("Ask Nova"); panel.setScaleX(1f); }
            public void onBeginningOfSpeech() {}
            public void onBufferReceived(byte[] x) {}
            public void onEndOfSpeech() { panel.setScaleX(1f); }
            public void onEvent(int t, Bundle b) {}
        });
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "te-IN");
        i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        rec.startListening(i);
    }

    private String first(Bundle b) {
        ArrayList<String> l = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return l == null || l.isEmpty() || l.get(0).isEmpty() ? null : l.get(0);
    }

    private void send(String cmd) {
        if (cmd.trim().length() == 0) return;
        if (MainActivity.self == null) { open("nova_cmd", cmd.trim()); return; }
        handler.removeCallbacksAndMessages(null);
        if (rec != null) rec.cancel();
        input.setText("");
        last = ""; stable = 0; polls = 0;
        reply.setText("…");
        reply.setVisibility(View.VISIBLE);
        MainActivity.self.assist(cmd.trim(), mode -> {
            if ("\"agent\"".equals(mode)) finish();
            else handler.postDelayed(poll, 700);
        });
    }

    private void open(String key, String value) {
        Intent i = new Intent(this, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (value == null) i.putExtra(key, true); else i.putExtra(key, value);
        startActivity(i);
        finish();
    }

    @Override
    protected void onStop() {
        super.onStop();
        handler.removeCallbacksAndMessages(null);
        if (rec != null) { rec.destroy(); rec = null; }
        if (NovaWakeService.inst != null && !MainActivity.vis) NovaWakeService.inst.setPaused(false);
    }
}