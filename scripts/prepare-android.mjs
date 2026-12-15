import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const ANDROID_DIR = path.join(ROOT, 'android');
const MANIFEST_PATH = path.join(ANDROID_DIR, 'app/src/main/AndroidManifest.xml');
const GRADLE_PATH = path.join(ANDROID_DIR, 'app/build.gradle');
const RES_DIR = path.join(ANDROID_DIR, 'app/src/main/res');

function parseVersionCode(versionStr) {
  const parts = String(versionStr || '1.0.0')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const [major = 1, minor = 0, patch = 0] = parts;
  return major * 10000 + minor * 100 + patch;
}

function patchManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    console.warn('AndroidManifest.xml not found, skipping manifest patch.');
    return;
  }

  let xml = fs.readFileSync(MANIFEST_PATH, 'utf-8');
  const requiredPermissions = [
    'android.permission.INTERNET',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.SCHEDULE_EXACT_ALARM',
    'android.permission.USE_EXACT_ALARM',
    'android.permission.VIBRATE',
    'android.permission.WAKE_LOCK',
    'android.permission.RECEIVE_BOOT_COMPLETED'
  ];

  const missingLines = requiredPermissions
    .filter((perm) => !xml.includes(perm))
    .map((perm) => `    <uses-permission android:name="${perm}" />`);

  let modified = false;

  if (missingLines.length > 0) {
    xml = xml.replace(
      /<application\b/,
      `${missingLines.join('\n')}\n\n    <application`
    );
    modified = true;
    console.log(`Patched AndroidManifest.xml with ${missingLines.length} notification permissions.`);
  } else {
    console.log('AndroidManifest.xml already contains all notification permissions.');
  }

  if (!xml.includes('android:scheme="toolhub"')) {
    const deepLinkFilter = `            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="toolhub" android:host="auth" />
            </intent-filter>
        </activity>`;
    xml = xml.replace(/<\/activity>/, deepLinkFilter);
    modified = true;
    console.log('Patched AndroidManifest.xml with toolhub://auth deep-link intent filter.');
  } else {
    console.log('AndroidManifest.xml already contains toolhub://auth deep-link intent filter.');
  }

  if (!xml.includes('VoiceAlarmReceiver')) {
    const receiverTag = `        <receiver android:name=".VoiceAlarmReceiver" android:exported="false" />
    </application>`;
    xml = xml.replace(/<\/application>/, receiverTag);
    modified = true;
    console.log('Patched AndroidManifest.xml with VoiceAlarmReceiver.');
  } else {
    console.log('AndroidManifest.xml already contains VoiceAlarmReceiver.');
  }

  if (modified) {
    fs.writeFileSync(MANIFEST_PATH, xml, 'utf-8');
  }
}

function findMainActivityFile(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findMainActivityFile(full);
      if (found) return found;
    } else if (entry.name === 'MainActivity.java') {
      return full;
    }
  }
  return null;
}

function installNativeVoiceAlertPlugin() {
  const javaRoot = path.join(ANDROID_DIR, 'app/src/main/java');
  const mainActivityPath =
    findMainActivityFile(javaRoot) ||
    path.join(javaRoot, 'vn/toolhub/app/MainActivity.java');

  if (!fs.existsSync(mainActivityPath)) {
    console.warn('MainActivity.java not found, skipping native VoiceAlert plugin installation.');
    return;
  }

  const mainActivitySource = fs.readFileSync(mainActivityPath, 'utf-8');
  const pkgMatch = mainActivitySource.match(/^\s*package\s+([a-zA-Z0-9_.]+)\s*;/m);
  const pkgName = pkgMatch ? pkgMatch[1] : 'vn.toolhub.app';
  const pkgDir = path.dirname(mainActivityPath);

  const receiverCode = `package ${pkgName};

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;

public class VoiceAlarmReceiver extends BroadcastReceiver {
    private TextToSpeech tts;

    @Override
    public void onReceive(Context context, Intent intent) {
        final String spokenText = intent != null ? intent.getStringExtra("spokenText") : null;
        if (spokenText == null || spokenText.trim().isEmpty()) {
            return;
        }

        final PendingResult pendingResult = goAsync();
        final AtomicBoolean finished = new AtomicBoolean(false);
        final PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        final PowerManager.WakeLock wakeLock = pm != null
                ? pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ToolHub:VoiceAlertWakeLock")
                : null;
        if (wakeLock != null) {
            try {
                wakeLock.acquire(20000L);
            } catch (Exception ignored) {
            }
        }

        final Runnable cleanup = () -> {
            if (!finished.compareAndSet(false, true)) return;
            try {
                if (tts != null) {
                    tts.stop();
                    tts.shutdown();
                    tts = null;
                }
            } catch (Exception ignored) {
            }
            try {
                if (wakeLock != null && wakeLock.isHeld()) {
                    wakeLock.release();
                }
            } catch (Exception ignored) {
            }
            try {
                pendingResult.finish();
            } catch (Exception ignored) {
            }
        };

        final Handler handler = new Handler(Looper.getMainLooper());
        handler.postDelayed(cleanup, 15000L);

        tts = new TextToSpeech(context.getApplicationContext(), status -> {
            if (status != TextToSpeech.SUCCESS || tts == null) {
                cleanup.run();
                return;
            }
            try {
                Locale viLocale = Locale.forLanguageTag("vi-VN");
                int langResult = tts.setLanguage(viLocale);
                if (langResult == TextToSpeech.LANG_MISSING_DATA || langResult == TextToSpeech.LANG_NOT_SUPPORTED) {
                    tts.setLanguage(Locale.forLanguageTag("vi"));
                }
                tts.setSpeechRate(1.0f);
                tts.setPitch(1.02f);
                tts.setAudioAttributes(
                        new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                                .build()
                );
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) {}

                    @Override
                    public void onDone(String utteranceId) {
                        handler.post(cleanup);
                    }

                    @Override
                    public void onError(String utteranceId) {
                        handler.post(cleanup);
                    }
                });

                Bundle params = new Bundle();
                params.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_NOTIFICATION);
                params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);
                String utteranceId = "toolhub_voice_" + System.currentTimeMillis();
                tts.speak(spokenText, TextToSpeech.QUEUE_FLUSH, params, utteranceId);
            } catch (Exception e) {
                cleanup.run();
            }
        });
    }
}
`;

  const pluginCode = `package ${pkgName};

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

@CapacitorPlugin(name = "VoiceAlert")
public class VoiceAlertPlugin extends Plugin {
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private String pendingText = null;

    @Override
    public void load() {
        super.load();
        initTts();
    }

    private void initTts() {
        if (tts != null) return;
        Context ctx = getContext();
        if (ctx == null) return;
        tts = new TextToSpeech(ctx.getApplicationContext(), status -> {
            if (status == TextToSpeech.SUCCESS && tts != null) {
                Locale viLocale = Locale.forLanguageTag("vi-VN");
                int langRes = tts.setLanguage(viLocale);
                if (langRes == TextToSpeech.LANG_MISSING_DATA || langRes == TextToSpeech.LANG_NOT_SUPPORTED) {
                    tts.setLanguage(Locale.forLanguageTag("vi"));
                }
                tts.setSpeechRate(1.0f);
                tts.setPitch(1.02f);
                tts.setAudioAttributes(
                        new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                                .build()
                );
                ttsReady = true;
                if (pendingText != null && !pendingText.isEmpty()) {
                    String toSpeak = pendingText;
                    pendingText = null;
                    speakNow(toSpeak);
                }
            }
        });
    }

    private void speakNow(String text) {
        if (tts == null || !ttsReady || text == null || text.trim().isEmpty()) return;
        Bundle params = new Bundle();
        params.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_NOTIFICATION);
        params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, "toolhub_fg_" + System.currentTimeMillis());
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        if (text == null || text.trim().isEmpty()) {
            call.resolve();
            return;
        }
        if (tts == null) {
            pendingText = text;
            initTts();
        } else if (!ttsReady) {
            pendingText = text;
        } else {
            speakNow(text);
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        pendingText = null;
        if (tts != null && ttsReady) {
            try {
                tts.stop();
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void scheduleVoiceAlert(PluginCall call) {
        Integer idObj = call.getInt("id", 0);
        String text = call.getString("text", "");
        Double triggerDouble = call.getDouble("triggerAtMs");
        if (idObj == null || text == null || text.trim().isEmpty() || triggerDouble == null) {
            call.resolve();
            return;
        }
        long triggerAtMs = triggerDouble.longValue();
        Context ctx = getContext();
        AlarmManager am = ctx != null ? (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE) : null;
        if (ctx == null || am == null) {
            call.resolve();
            return;
        }

        Intent intent = new Intent(ctx, VoiceAlarmReceiver.class);
        intent.putExtra("spokenText", text);
        PendingIntent pi = PendingIntent.getBroadcast(
                ctx,
                idObj,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (am.canScheduleExactAlarms()) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                }
            } else {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            }
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
        }
        call.resolve();
    }

    @PluginMethod
    public void cancelVoiceAlerts(PluginCall call) {
        JSArray ids = call.getArray("ids");
        Context ctx = getContext();
        AlarmManager am = ctx != null ? (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE) : null;
        if (ids != null && ctx != null && am != null) {
            for (int i = 0; i < ids.length(); i++) {
                try {
                    int id = ids.getInt(i);
                    Intent intent = new Intent(ctx, VoiceAlarmReceiver.class);
                    PendingIntent pi = PendingIntent.getBroadcast(
                            ctx,
                            id,
                            intent,
                            PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
                    );
                    if (pi != null) {
                        am.cancel(pi);
                        pi.cancel();
                    }
                } catch (Exception ignored) {
                }
            }
        }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            try {
                tts.stop();
                tts.shutdown();
            } catch (Exception ignored) {
            }
            tts = null;
            ttsReady = false;
        }
        super.handleOnDestroy();
    }
}
`;

  fs.writeFileSync(path.join(pkgDir, 'VoiceAlarmReceiver.java'), receiverCode, 'utf-8');
  fs.writeFileSync(path.join(pkgDir, 'VoiceAlertPlugin.java'), pluginCode, 'utf-8');

  const mainActivityCode = `package ${pkgName};

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(VoiceAlertPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(
                this,
                SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT),
                SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT)
        );
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets insets = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                v.setPadding(insets.left, insets.top, insets.right, insets.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentView);
        }
    }
}
`;

  fs.writeFileSync(mainActivityPath, mainActivityCode, 'utf-8');
  console.log(`Updated ${mainActivityPath} with VoiceAlertPlugin & native status bar insets (package ${pkgName}).`);
}

function patchGradleVersion(versionStr) {
  if (!fs.existsSync(GRADLE_PATH)) {
    console.warn('android/app/build.gradle not found, skipping version patch.');
    return;
  }

  const versionCode = parseVersionCode(versionStr);
  let gradle = fs.readFileSync(GRADLE_PATH, 'utf-8');
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${versionStr}"`);
  fs.writeFileSync(GRADLE_PATH, gradle, 'utf-8');
  console.log(`Updated build.gradle -> versionName "${versionStr}", versionCode ${versionCode}`);
}

async function generateAndroidIcons() {
  const sourceIcon = path.join(ROOT, 'public/pwa-512x512.png');
  const sourceMaskable = path.join(ROOT, 'public/pwa-maskable-512x512.png');
  if (!fs.existsSync(sourceIcon) || !fs.existsSync(RES_DIR)) {
    console.warn('Source PWA icon or android res dir missing, skipping icon generation.');
    return;
  }

  const densities = [
    { dir: 'mipmap-mdpi', size: 48, fgSize: 108 },
    { dir: 'mipmap-hdpi', size: 72, fgSize: 162 },
    { dir: 'mipmap-xhdpi', size: 96, fgSize: 216 },
    { dir: 'mipmap-xxhdpi', size: 144, fgSize: 324 },
    { dir: 'mipmap-xxxhdpi', size: 192, fgSize: 432 }
  ];

  const fgSource = fs.existsSync(sourceMaskable) ? sourceMaskable : sourceIcon;

  for (const d of densities) {
    const outDir = path.join(RES_DIR, d.dir);
    if (!fs.existsSync(outDir)) continue;

    await sharp(sourceIcon)
      .resize(d.size, d.size)
      .png()
      .toFile(path.join(outDir, 'ic_launcher.png'));

    await sharp(sourceIcon)
      .resize(d.size, d.size)
      .png()
      .toFile(path.join(outDir, 'ic_launcher_round.png'));

    await sharp(fgSource)
      .resize(d.fgSize, d.fgSize)
      .png()
      .toFile(path.join(outDir, 'ic_launcher_foreground.png'));
  }

  console.log('Generated Android launcher icons from public/pwa-512x512.png.');
}

async function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'));
  const versionStr = pkg.version || '1.5.1';
  patchManifest();
  installNativeVoiceAlertPlugin();
  patchGradleVersion(versionStr);
  await generateAndroidIcons();
}

main().catch((err) => {
  console.error('Failed to prepare Android project:', err);
  process.exit(1);
});
