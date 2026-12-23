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
    private int stable, polls, tries;
    private boolean waiting;
    private View orb;
    private boolean live, share, paused;
    private TextView shareBtn, pauseBtn, closeBtn, header;
    private View barBox;
    private android.webkit.WebView engine;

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

        header = button("✦ Nova AI • Live Voice", null);
        header.setBackground(round(0xEE26272B, 24));
        header.setVisibility(View.GONE);
        panel.addView(header, new LinearLayout.LayoutParams(-2, -2));
        TextView screen = button("▣  Share screen with Nova Live", v -> startLive(true));
        screen.setBackground(round(0xEE26272B, 24));
        panel.addView(screen, new LinearLayout.LayoutParams(-2, -2));

        TextView circle = button("⭕ సర్కిల్ చేసి అడుగు", v -> startCircle(root));
        circle.setBackground(round(0xEE26272B, 24));
        panel.addView(circle, new LinearLayout.LayoutParams(-2, -2));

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

        orb = new View(this);
        GradientDrawable ball = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{0xFF4DF0E1, 0xFF5B6DEF, 0xFFD388FF});
        ball.setShape(GradientDrawable.OVAL);
        ball.setStroke(dp(3), 0x55FFFFFF);
        orb.setBackground(ball);
        orb.setOnClickListener(v -> {
            if (engine != null) return;
            if (MainActivity.self != null) MainActivity.self.eval("window.speechSynthesis&&speechSynthesis.cancel()", null);
            tries = 0; paused = false; listen();
        });
        LinearLayout.LayoutParams op = new LinearLayout.LayoutParams(-1, -2);
        op.topMargin = dp(12);
        LinearLayout controls = new LinearLayout(this);
        controls.setGravity(Gravity.CENTER);
        shareBtn = button("▣", v -> {
            share = !share; paintShare();
            if (share) { stopEngine(); paused = false; listen(); } else realLive();
        });
        pauseBtn = button("🎤", v -> {
            paused = !paused;
            pauseBtn.setText(paused ? "▶" : "🎤");
            if (engine != null) { engine.evaluateJavascript("paused=" + paused, null); return; }
            if (paused) { handler.removeCallbacksAndMessages(null); if (rec != null) rec.cancel(); }
            else listen();
        });
        closeBtn = button("✕", v -> finish());
        for (TextView t : new TextView[]{shareBtn, pauseBtn, closeBtn}) {
            t.setBackground(round(0xEE33343A, 30));
            t.setGravity(Gravity.CENTER);
            t.setVisibility(View.GONE);
        }
        LinearLayout.LayoutParams side = new LinearLayout.LayoutParams(dp(52), dp(52));
        side.setMargins(dp(10), 0, dp(10), 0);
        controls.addView(shareBtn, side);
        controls.addView(orb, new LinearLayout.LayoutParams(dp(72), dp(72)));
        controls.addView(pauseBtn, new LinearLayout.LayoutParams(side));
        controls.addView(closeBtn, new LinearLayout.LayoutParams(side));
        panel.addView(controls, op);
        android.animation.ObjectAnimator spin = android.animation.ObjectAnimator.ofFloat(orb, "rotation", 0f, 360f);
        spin.setDuration(2600);
        spin.setRepeatCount(android.animation.ValueAnimator.INFINITE);
        spin.setInterpolator(new android.view.animation.LinearInterpolator());
        spin.start();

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
        bar.addView(button("＋", v -> open("nova_quiet", null)));
        input.setPadding(dp(4), dp(16), dp(8), dp(16));
        bar.addView(input, new LinearLayout.LayoutParams(0, -2, 1));
        bar.addView(button("🎤", v -> listen()));
        bar.addView(button("ılıl", v -> startLive(false)));
        barBox = border;

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(10);
        panel.addView(border, lp);
        root.addView(panel, new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM));
        setContentView(root);

        panel.setTranslationY(dp(200));
        panel.animate().translationY(0).setDuration(220).start();

        if (NovaWakeService.inst != null) NovaWakeService.inst.setPaused(true);
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) handler.postDelayed(() -> listen(), 700);
        else requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, 1);
    }

    private void startLive(boolean screenOn) {
        live = true; share = screenOn; paused = false; tries = 0;
        barBox.setVisibility(View.GONE);
        for (View v : new View[]{header, shareBtn, pauseBtn, closeBtn}) v.setVisibility(View.VISIBLE);
        paintShare();
        if (share) listen(); else realLive();
    }

    /* JavaScript bridge for the Live API page. */
    public class LiveBridge {
        @android.webkit.JavascriptInterface
        public void task(final String cmd) {
            runOnUiThread(() -> {
                if (MainActivity.self == null || cmd.trim().isEmpty()) return;
                MainActivity.self.assist(cmd.trim(), mode -> {
                    /* Screen tasks need the app underneath to be visible, so close the bar. */
                    if ("\"agent\"".equals(mode)) handler.postDelayed(() -> finish(), 2500);
                });
            });
        }

        @android.webkit.JavascriptInterface
        public void text(final String t) {
            runOnUiThread(() -> { reply.setText(t); reply.setVisibility(View.VISIBLE); });
        }
    }

    private void realLive() {
        if (MainActivity.self == null) { new LiveBridge().text("ముందు NOVA యాప్ ఒకసారి తెరవండి"); return; }
        handler.removeCallbacksAndMessages(null);
        waiting = true;
        if (rec != null) { rec.destroy(); rec = null; }
        MainActivity.self.eval("(window.speechSynthesis&&speechSynthesis.cancel(), cfg.p.gemini.key||'')", json -> {
            try {
                String key = String.valueOf(new org.json.JSONTokener(json).nextValue()).split("[,\\s]+")[0];
                if (key.length() < 20) { new LiveBridge().text("NOVA settings లో Gemini API key పెట్టండి"); return; }
                java.io.InputStream in = getAssets().open("nova-live.html");
                String html = new java.util.Scanner(in, "UTF-8").useDelimiter("\\A").next();
                in.close();
                stopEngine();
                engine = new android.webkit.WebView(this);
                engine.getSettings().setJavaScriptEnabled(true);
                engine.getSettings().setMediaPlaybackRequiresUserGesture(false);
                engine.addJavascriptInterface(new LiveBridge(), "Live");
                engine.setWebChromeClient(new android.webkit.WebChromeClient() {
                    @Override public void onPermissionRequest(android.webkit.PermissionRequest r) { r.grant(r.getResources()); }
                });
                engine.setWebViewClient(new android.webkit.WebViewClient() {
                    @Override public void onPageFinished(android.webkit.WebView w, String url) {
                        w.evaluateJavascript("start(" + org.json.JSONObject.quote(key) + ")", null);
                    }
                });
                panel.addView(engine, new LinearLayout.LayoutParams(1, 1));
                engine.loadDataWithBaseURL("https://nova.local/", html, "text/html", "UTF-8", null);
            } catch (Exception e) { new LiveBridge().text("Nova Live మొదలుకాలేదు: " + e.getMessage()); }
        });
    }

    private void stopEngine() {
        if (engine == null) return;
        panel.removeView(engine);
        engine.destroy();
        engine = null;
    }

    private void paintShare() {
        shareBtn.setBackground(round(share ? 0xFFE5484D : 0xEE33343A, 30));
        header.setText(share ? "✦ Nova Live • Sharing screen" : "✦ Nova AI • Live Voice");
    }

    private void startCircle(final FrameLayout root) {
        if (MainActivity.self == null) { reply.setText("ముందు NOVA యాప్ ఒకసారి తెరవండి"); reply.setVisibility(View.VISIBLE); return; }
        handler.removeCallbacksAndMessages(null);
        waiting = true;
        if (rec != null) rec.cancel();
        panel.setVisibility(View.INVISIBLE);
        final android.graphics.Path path = new android.graphics.Path();
        final android.graphics.Paint paint = new android.graphics.Paint(1);
        paint.setStyle(android.graphics.Paint.Style.STROKE);
        paint.setStrokeWidth(dp(5));
        paint.setColor(0xFF7FD8FF);
        paint.setShadowLayer(dp(10), 0, 0, 0xFFB388FF);
        final View pad = new View(this) {
            @Override protected void onDraw(android.graphics.Canvas c) { c.drawPath(path, paint); }
        };
        pad.setOnTouchListener((v, e) -> {
            if (e.getAction() == android.view.MotionEvent.ACTION_DOWN) path.moveTo(e.getX(), e.getY());
            else path.lineTo(e.getX(), e.getY());
            v.invalidate();
            if (e.getAction() == android.view.MotionEvent.ACTION_UP) {
                android.graphics.RectF r = new android.graphics.RectF();
                path.computeBounds(r, true);
                int[] at = new int[2];
                v.getLocationOnScreen(at);
                r.offset(at[0], at[1]);
                android.util.DisplayMetrics m = new android.util.DisplayMetrics();
                getWindowManager().getDefaultDisplay().getRealMetrics(m);
                root.removeView(v);
                if (r.width() < dp(20) || r.height() < dp(20)) { panel.setVisibility(View.VISIBLE); return true; }
                String js = "window.__novaCircle(" + r.left / m.widthPixels + "," + r.top / m.heightPixels + ","
                        + r.right / m.widthPixels + "," + r.bottom / m.heightPixels + ")";
                handler.postDelayed(() -> MainActivity.self.eval(js, null), 300);
                handler.postDelayed(() -> {
                    panel.setVisibility(View.VISIBLE);
                    reply.setText("…");
                    reply.setVisibility(View.VISIBLE);
                    last = ""; stable = 0; polls = 0;
                    handler.post(poll);
                }, 2500);
            }
            return true;
        });
        root.addView(pad, new FrameLayout.LayoutParams(-1, -1));
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) listen();
    }

    private void listen() {
        if (paused) return;
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { input.setHint("Type your command"); return; }
        handler.removeCallbacksAndMessages(null);
        waiting = false;
        if (rec != null) rec.destroy();
        rec = SpeechRecognizer.createSpeechRecognizer(this);
        rec.setRecognitionListener(new RecognitionListener() {
            public void onReadyForSpeech(Bundle b) { input.setHint("Listening…"); }
            public void onRmsChanged(float db) { float s = 1f + Math.max(0, db) / 18f; orb.setScaleX(s); orb.setScaleY(s); }
            public void onPartialResults(Bundle b) { String s = first(b); if (s != null) input.setText(s); }
            public void onResults(Bundle b) { String s = first(b); if (s != null) { tries = 0; send(s); } }
            public void onError(int e) {
                orb.setScaleX(1f); orb.setScaleY(1f);
                input.setHint("Ask Nova");
                if (!waiting && !paused && (++tries <= 3 || live)) handler.postDelayed(() -> listen(), 700);
            }
            public void onBeginningOfSpeech() {}
            public void onBufferReceived(byte[] x) {}
            public void onEndOfSpeech() { orb.setScaleX(1f); orb.setScaleY(1f); }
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
        waiting = true;
        last = ""; stable = 0; polls = 0;
        reply.setText("…");
        reply.setVisibility(View.VISIBLE);
        if (live && share) {
            MainActivity.self.eval("window.__novaLive(" + org.json.JSONObject.quote(cmd.trim()) + ")", null);
            handler.postDelayed(poll, 700);
            return;
        }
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
        stopEngine();
        handler.removeCallbacksAndMessages(null);
        if (rec != null) { rec.destroy(); rec = null; }
        if (NovaWakeService.inst != null && !MainActivity.vis) NovaWakeService.inst.setPaused(false);
    }
}
