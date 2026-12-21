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
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.RECORD_AUDIO',
    'android.permission.MODIFY_AUDIO_SETTINGS',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.SCHEDULE_EXACT_ALARM',
    'android.permission.USE_EXACT_ALARM',
    'android.permission.VIBRATE',
    'android.permission.WAKE_LOCK',
    'android.permission.RECEIVE_BOOT_COMPLETED',
    'android.permission.REQUEST_INSTALL_PACKAGES',
    'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    'android.permission.USE_FULL_SCREEN_INTENT'
  ];

  const optionalFeatures = [
    'android.hardware.microphone',
    'android.hardware.location.gps'
  ];

  const missingLines = [
    ...requiredPermissions
      .filter((perm) => !xml.includes(perm))
      .map((perm) => `    <uses-permission android:name="${perm}" />`),
    ...optionalFeatures
      .filter((feat) => !xml.includes(feat))
      .map((feat) => `    <uses-feature android:name="${feat}" android:required="false" />`)
  ];

  let modified = false;

  if (missingLines.length > 0) {
    xml = xml.replace(
      /<application\b/,
      `${missingLines.join('\n')}\n\n    <application`
    );
    modified = true;
    console.log(`Patched AndroidManifest.xml with ${missingLines.length} permissions/features.`);
  } else {
    console.log('AndroidManifest.xml already contains all required permissions and features.');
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

  if (xml.includes('android:windowSoftInputMode=')) {
    const updatedXml = xml.replace(
      /android:windowSoftInputMode="[^"]*"/,
      'android:windowSoftInputMode="adjustResize"'
    );
    if (updatedXml !== xml) {
      xml = updatedXml;
      modified = true;
      console.log('Updated AndroidManifest.xml activity windowSoftInputMode to adjustResize.');
    }
  } else if (xml.includes('<activity')) {
    xml = xml.replace(
      /<activity\b/,
      '<activity\n            android:windowSoftInputMode="adjustResize"'
    );
    modified = true;
    console.log('Patched AndroidManifest.xml with android:windowSoftInputMode="adjustResize".');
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

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;

public class VoiceAlarmReceiver extends BroadcastReceiver {
    public static final String CHANNEL_ID = "toolhub_lockscreen_alerts_v2";
    private TextToSpeech tts;

    public static void ensureNotificationChannel(Context context) {
        if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel existing = nm.getNotificationChannel(CHANNEL_ID);
            if (existing != null) return;

            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Nhắc lịch & Báo cáo ToolHub",
                    NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Thông báo nhắc lịch học, sự kiện, lịch làm việc, việc cần làm và báo cáo (hiển thị cả khi khóa màn hình)");
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            channel.enableVibration(true);
            channel.setVibrationPattern(new long[]{0L, 260L, 140L, 260L});
            channel.enableLights(true);
            channel.setLightColor(0xFF2563EB);
            try {
                channel.setBypassDnd(true);
            } catch (Exception ignored) {
            }
            Uri defaultSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            if (defaultSound != null) {
                channel.setSound(
                        defaultSound,
                        new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build()
                );
            }
            nm.createNotificationChannel(channel);
        } catch (Exception ignored) {
        }
    }

    public static void postLockScreenNotification(
            Context context,
            int notifId,
            String title,
            String body,
            String kind
    ) {
        if (context == null || title == null || title.trim().isEmpty()) return;
        try {
            ensureNotificationChannel(context);
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            Intent launchIntent = new Intent(context, MainActivity.class);
            launchIntent.setFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK
                            | Intent.FLAG_ACTIVITY_CLEAR_TOP
                            | Intent.FLAG_ACTIVITY_SINGLE_TOP
            );
            if (kind != null && !kind.trim().isEmpty()) {
                launchIntent.putExtra("toolhub_notif_kind", kind);
            }
            PendingIntent launchPi = PendingIntent.getActivity(
                    context,
                    notifId,
                    launchIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            String safeBody = body != null && !body.trim().isEmpty() ? body : title;
            Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? new Notification.Builder(context, CHANNEL_ID)
                    : new Notification.Builder(context);

            builder.setSmallIcon(context.getApplicationInfo().icon)
                    .setContentTitle(title)
                    .setContentText(safeBody)
                    .setStyle(new Notification.BigTextStyle().bigText(safeBody))
                    .setVisibility(Notification.VISIBILITY_PUBLIC)
                    .setCategory(Notification.CATEGORY_ALARM)
                    .setAutoCancel(true)
                    .setShowWhen(true)
                    .setWhen(System.currentTimeMillis())
                    .setContentIntent(launchPi);

            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                builder.setPriority(Notification.PRIORITY_MAX);
                builder.setDefaults(Notification.DEFAULT_ALL);
            }

            nm.notify(notifId, builder.build());
        } catch (Exception ignored) {
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;

        final int notifId = intent.getIntExtra("notifId", (int) (System.currentTimeMillis() % 90000000L) + 1000);
        final String title = intent.getStringExtra("title");
        final String body = intent.getStringExtra("body");
        final String kind = intent.getStringExtra("kind");
        final String spokenText = intent.getStringExtra("spokenText");

        final boolean hasNotification = title != null && !title.trim().isEmpty();
        final boolean hasSpeech = spokenText != null && !spokenText.trim().isEmpty();
        if (!hasNotification && !hasSpeech) {
            return;
        }

        final PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock screenWakeLock = null;
        if (pm != null) {
            try {
                if (!pm.isInteractive()) {
                    screenWakeLock = pm.newWakeLock(
                            PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                            "ToolHub:LockScreenWake"
                    );
                    screenWakeLock.acquire(4500L);
                }
            } catch (Exception ignored) {
                screenWakeLock = null;
            }
        }

        if (hasNotification) {
            postLockScreenNotification(context, notifId, title, body, kind);
        }

        if (!hasSpeech) {
            try {
                if (screenWakeLock != null && screenWakeLock.isHeld()) {
                    screenWakeLock.release();
                }
            } catch (Exception ignored) {
            }
            return;
        }

        final PendingResult pendingResult = goAsync();
        final AtomicBoolean finished = new AtomicBoolean(false);
        final PowerManager.WakeLock cpuWakeLock = pm != null
                ? pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ToolHub:VoiceAlertWakeLock")
                : null;
        if (cpuWakeLock != null) {
            try {
                cpuWakeLock.acquire(22000L);
            } catch (Exception ignored) {
            }
        }

        final PowerManager.WakeLock finalScreenWakeLock = screenWakeLock;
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
                if (cpuWakeLock != null && cpuWakeLock.isHeld()) {
                    cpuWakeLock.release();
                }
            } catch (Exception ignored) {
            }
            try {
                if (finalScreenWakeLock != null && finalScreenWakeLock.isHeld()) {
                    finalScreenWakeLock.release();
                }
            } catch (Exception ignored) {
            }
            try {
                pendingResult.finish();
            } catch (Exception ignored) {
            }
        };

        final Handler handler = new Handler(Looper.getMainLooper());
        handler.postDelayed(cleanup, 16000L);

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

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@CapacitorPlugin(name = "VoiceAlert")
public class VoiceAlertPlugin extends Plugin {
    private static volatile String pendingNotificationKind = null;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private String pendingText = null;
    private MediaPlayer activeMediaPlayer = null;
    private File activeAudioFile = null;

    public static void setPendingNotificationKind(String kind) {
        if (kind != null && !kind.trim().isEmpty()) {
            pendingNotificationKind = kind.trim();
        }
    }

    @Override
    public void load() {
        super.load();
        Context ctx = getContext();
        if (ctx != null) {
            VoiceAlarmReceiver.ensureNotificationChannel(ctx);
        }
        initTts();
    }

    private synchronized void releaseMediaPlayer() {
        if (activeMediaPlayer != null) {
            try {
                if (activeMediaPlayer.isPlaying()) {
                    activeMediaPlayer.stop();
                }
            } catch (Exception ignored) {
            }
            try {
                activeMediaPlayer.release();
            } catch (Exception ignored) {
            }
            activeMediaPlayer = null;
        }
        if (activeAudioFile != null) {
            try {
                activeAudioFile.delete();
            } catch (Exception ignored) {
            }
            activeAudioFile = null;
        }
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
                                .setUsage(AudioAttributes.USAGE_MEDIA)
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
        releaseMediaPlayer();
        Bundle params = new Bundle();
        params.putInt(TextToSpeech.Engine.KEY_PARAM_STREAM, AudioManager.STREAM_MUSIC);
        params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f);
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, "toolhub_fg_" + System.currentTimeMillis());
    }

    @PluginMethod
    public void playAudioBase64(PluginCall call) {
        Context ctx = getContext();
        String base64 = call.getString("base64", "");
        if (ctx == null || base64 == null || base64.trim().isEmpty()) {
            JSObject ret = new JSObject();
            ret.put("played", false);
            call.resolve(ret);
            return;
        }

        try {
            pendingText = null;
            if (tts != null && ttsReady) {
                try {
                    tts.stop();
                } catch (Exception ignored) {
                }
            }
            releaseMediaPlayer();

            byte[] audioBytes = Base64.decode(base64, Base64.DEFAULT);
            File tempFile = File.createTempFile("toolhub_tts_", ".wav", ctx.getCacheDir());
            try (FileOutputStream fos = new FileOutputStream(tempFile)) {
                fos.write(audioBytes);
                fos.flush();
            }

            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(
                    new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build()
            );
            mp.setDataSource(tempFile.getAbsolutePath());
            mp.prepare();
            int durationMs = mp.getDuration();

            synchronized (this) {
                activeMediaPlayer = mp;
                activeAudioFile = tempFile;
            }

            mp.setOnCompletionListener(player -> releaseMediaPlayer());
            mp.setOnErrorListener((player, what, extra) -> {
                releaseMediaPlayer();
                return true;
            });
            mp.start();

            JSObject ret = new JSObject();
            ret.put("played", true);
            ret.put("durationMs", durationMs > 0 ? durationMs : 4500);
            call.resolve(ret);
        } catch (Exception e) {
            releaseMediaPlayer();
            JSObject ret = new JSObject();
            ret.put("played", false);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void playNotificationTone(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            try {
                Uri toneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                if (toneUri == null) {
                    toneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                }
                if (toneUri != null) {
                    Ringtone ringtone = RingtoneManager.getRingtone(ctx.getApplicationContext(), toneUri);
                    if (ringtone != null) {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                            ringtone.setAudioAttributes(
                                    new AudioAttributes.Builder()
                                            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                            .build()
                            );
                        }
                        ringtone.play();
                    }
                }
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        if (text == null || text.trim().isEmpty()) {
            call.resolve();
            return;
        }
        releaseMediaPlayer();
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
        releaseMediaPlayer();
        if (tts != null && ttsReady) {
            try {
                tts.stop();
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void showLockScreenNotification(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve();
            return;
        }
        Integer idObj = call.getInt("id", (int) (System.currentTimeMillis() % 90000000L) + 1000);
        String title = call.getString("title", "");
        String body = call.getString("body", "");
        String kind = call.getString("kind", "");
        if (title != null && !title.trim().isEmpty()) {
            VoiceAlarmReceiver.postLockScreenNotification(
                    ctx,
                    idObj != null ? idObj : 1001,
                    title,
                    body,
                    kind
            );
        }
        call.resolve();
    }

    @PluginMethod
    public void consumePendingNotificationKind(PluginCall call) {
        String kind = pendingNotificationKind;
        pendingNotificationKind = null;
        JSObject ret = new JSObject();
        ret.put("kind", kind != null ? kind : "");
        call.resolve(ret);
    }

    @PluginMethod
    public void getAllPermissionsStatus(PluginCall call) {
        Context ctx = getContext();
        boolean microphone = false;
        boolean location = false;
        boolean notifications = true;
        boolean exactAlarm = true;
        boolean ignoringBatteryOptimizations = true;
        boolean installPackages = true;

        if (ctx != null) {
            microphone = ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO)
                    == PackageManager.PERMISSION_GRANTED;

            boolean fineLoc = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED;
            boolean coarseLoc = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED;
            location = fineLoc || coarseLoc;

            try {
                boolean notifEnabled = NotificationManagerCompat.from(ctx).areNotificationsEnabled();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    boolean postGranted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                            == PackageManager.PERMISSION_GRANTED;
                    notifications = postGranted && notifEnabled;
                } else {
                    notifications = notifEnabled;
                }
            } catch (Exception ignored) {
            }

            try {
                AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
                if (am != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    exactAlarm = am.canScheduleExactAlarms();
                }
            } catch (Exception ignored) {
            }

            try {
                PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
                if (pm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    ignoringBatteryOptimizations = pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
                }
            } catch (Exception ignored) {
            }

            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    installPackages = ctx.getPackageManager().canRequestPackageInstalls();
                }
            } catch (Exception ignored) {
            }
        }

        JSObject ret = new JSObject();
        ret.put("microphone", microphone);
        ret.put("location", location);
        ret.put("notifications", notifications);
        ret.put("exactAlarm", exactAlarm);
        ret.put("ignoringBatteryOptimizations", ignoringBatteryOptimizations);
        ret.put("installPackages", installPackages);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestCorePermissions(PluginCall call) {
        Context ctx = getContext();
        Activity activity = getActivity();
        if (ctx == null || activity == null) {
            JSObject ret = new JSObject();
            ret.put("requestedCount", 0);
            call.resolve(ret);
            return;
        }

        List<String> toRequest = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                toRequest.add(Manifest.permission.POST_NOTIFICATIONS);
            }
        }
        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            toRequest.add(Manifest.permission.RECORD_AUDIO);
        }
        boolean hasFine = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        boolean hasCoarse = ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        if (!hasFine && !hasCoarse) {
            toRequest.add(Manifest.permission.ACCESS_FINE_LOCATION);
            toRequest.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        }

        if (!toRequest.isEmpty()) {
            ActivityCompat.requestPermissions(
                    activity,
                    toRequest.toArray(new String[0]),
                    9001
            );
        }

        JSObject ret = new JSObject();
        ret.put("requestedCount", toRequest.size());
        call.resolve(ret);
    }

    @PluginMethod
    public void getBackgroundAlarmStatus(PluginCall call) {
        Context ctx = getContext();
        boolean exactAlarmAllowed = true;
        boolean ignoringBatteryOptimizations = true;
        if (ctx != null) {
            try {
                AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
                if (am != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    exactAlarmAllowed = am.canScheduleExactAlarms();
                }
            } catch (Exception ignored) {
            }
            try {
                PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
                if (pm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    ignoringBatteryOptimizations = pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
                }
            } catch (Exception ignored) {
            }
        }
        JSObject ret = new JSObject();
        ret.put("exactAlarmAllowed", exactAlarmAllowed);
        ret.put("ignoringBatteryOptimizations", ignoringBatteryOptimizations);
        call.resolve(ret);
    }

    @PluginMethod
    public void openBackgroundAlarmSettings(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve();
            return;
        }
        String target = call.getString("target", "auto");
        String pkg = ctx.getPackageName();

        boolean exactAlarmAllowed = true;
        boolean ignoringBatteryOptimizations = true;
        boolean installPackagesAllowed = true;
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                exactAlarmAllowed = am.canScheduleExactAlarms();
            }
        } catch (Exception ignored) {
        }
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                ignoringBatteryOptimizations = pm.isIgnoringBatteryOptimizations(pkg);
            }
        } catch (Exception ignored) {
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                installPackagesAllowed = ctx.getPackageManager().canRequestPackageInstalls();
            }
        } catch (Exception ignored) {
        }

        Intent intent = null;
        if ("app_settings".equals(target)) {
            intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + pkg));
        } else if ("battery".equals(target) || ("auto".equals(target) && !ignoringBatteryOptimizations)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                intent.setData(Uri.parse("package:" + pkg));
            }
        } else if ("exact_alarm".equals(target) || ("auto".equals(target) && !exactAlarmAllowed)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                intent.setData(Uri.parse("package:" + pkg));
            }
        } else if ("install_packages".equals(target) || ("auto".equals(target) && !installPackagesAllowed)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                intent.setData(Uri.parse("package:" + pkg));
            }
        } else if ("notifications".equals(target) || "auto".equals(target)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, pkg);
            }
        }

        try {
            if (intent != null) {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            } else {
                Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                fallback.setData(Uri.parse("package:" + pkg));
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
            }
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                fallback.setData(Uri.parse("package:" + pkg));
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void scheduleVoiceAlert(PluginCall call) {
        Integer idObj = call.getInt("id", 0);
        String title = call.getString("title", "");
        String body = call.getString("body", "");
        String text = call.getString("text", "");
        String kind = call.getString("kind", "");
        Double triggerDouble = call.getDouble("triggerAtMs");

        boolean hasTitle = title != null && !title.trim().isEmpty();
        boolean hasText = text != null && !text.trim().isEmpty();
        if (idObj == null || (!hasTitle && !hasText) || triggerDouble == null) {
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

        VoiceAlarmReceiver.ensureNotificationChannel(ctx);

        Intent intent = new Intent(ctx, VoiceAlarmReceiver.class);
        intent.putExtra("notifId", idObj);
        intent.putExtra("title", title != null ? title : "");
        intent.putExtra("body", body != null ? body : "");
        intent.putExtra("spokenText", text != null ? text : "");
        intent.putExtra("kind", kind != null ? kind : "");
        PendingIntent pi = PendingIntent.getBroadcast(
                ctx,
                idObj,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent showIntent = new Intent(ctx, MainActivity.class);
        showIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (kind != null && !kind.trim().isEmpty()) {
            showIntent.putExtra("toolhub_notif_kind", kind);
        }
        PendingIntent showPi = PendingIntent.getActivity(
                ctx,
                idObj + 50000000,
                showIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        try {
            boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
            if (canExact) {
                // setAlarmClock wakes the device out of deep Doze and fires reliably on lock screen
                AlarmManager.AlarmClockInfo clockInfo = new AlarmManager.AlarmClockInfo(triggerAtMs, showPi);
                am.setAlarmClock(clockInfo, pi);
            } else {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            }
        } catch (SecurityException e) {
            try {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } catch (Exception ignored) {
            }
        } catch (Exception e) {
            try {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } catch (Exception ignored) {
            }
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

  const appUpdatePluginCode = `package ${pkgName};

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        final String downloadUrl = call.getString("url", "");
        if (downloadUrl == null || !downloadUrl.startsWith("https://")) {
            call.reject("Invalid HTTPS APK URL");
            return;
        }

        final Context ctx = getContext();
        if (ctx == null) {
            call.reject("Android context unavailable");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
            try {
                Intent settingsIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + ctx.getPackageName())
                );
                settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(settingsIntent);
            } catch (Exception ignored) {
            }
            JSObject res = new JSObject();
            res.put("needsPermission", true);
            call.resolve(res);
            return;
        }

        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String currentUrl = downloadUrl;
                for (int hops = 0; hops < 6; hops++) {
                    URL url = new URL(currentUrl);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("Accept", "application/octet-stream");
                    int status = conn.getResponseCode();
                    if (status == HttpURLConnection.HTTP_MOVED_TEMP
                            || status == HttpURLConnection.HTTP_MOVED_PERM
                            || status == HttpURLConnection.HTTP_SEE_OTHER
                            || status == 307
                            || status == 308) {
                        String nextLocation = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (nextLocation == null || nextLocation.isEmpty()) {
                            throw new Exception("Redirect missing Location header");
                        }
                        currentUrl = nextLocation;
                    } else {
                        break;
                    }
                }

                if (conn == null || conn.getResponseCode() < 200 || conn.getResponseCode() >= 300) {
                    int code = conn != null ? conn.getResponseCode() : 0;
                    throw new Exception("HTTP " + code);
                }

                long totalLength = conn.getContentLengthLong();
                File apkFile = new File(ctx.getCacheDir(), "ToolHub-update.apk");
                if (apkFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    apkFile.delete();
                }

                try (InputStream input = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream output = new FileOutputStream(apkFile)) {
                    byte[] buffer = new byte[16384];
                    long downloaded = 0;
                    int lastPercent = -1;
                    int count;
                    while ((count = input.read(buffer)) != -1) {
                        output.write(buffer, 0, count);
                        downloaded += count;
                        if (totalLength > 0) {
                            int percent = (int) Math.min(100, (downloaded * 100L) / totalLength);
                            if (percent != lastPercent && (percent % 2 == 0 || percent == 100)) {
                                lastPercent = percent;
                                JSObject prog = new JSObject();
                                prog.put("progress", percent);
                                notifyListeners("downloadProgress", prog);
                            }
                        }
                    }
                    output.flush();
                }

                Uri apkUri = FileProvider.getUriForFile(
                        ctx,
                        ctx.getPackageName() + ".fileprovider",
                        apkFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(installIntent);

                JSObject res = new JSObject();
                res.put("startedInstall", true);
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Download failed: " + e.getMessage());
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
`;

  const localAuthServerPluginCode = `package ${pkgName};

import android.content.Context;
import android.content.Intent;
import android.content.res.AssetManager;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "LocalAuthServer")
public class LocalAuthServerPlugin extends Plugin {
    private ServerSocket serverSocket;
    private ExecutorService acceptExecutor;
    private ExecutorService clientExecutor;
    private volatile boolean running = false;

    @PluginMethod
    public void openExternalBrowser(PluginCall call) {
        String targetUrl = call.getString("url", "");
        Context ctx = getContext();
        if (ctx == null || targetUrl == null || (!targetUrl.startsWith("https://") && !targetUrl.startsWith("http://"))) {
            call.reject("Invalid browser URL");
            return;
        }
        try {
            Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(targetUrl));
            browserIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            browserIntent.setPackage("com.android.chrome");
            try {
                ctx.startActivity(browserIntent);
            } catch (Exception e) {
                browserIntent.setPackage(null);
                ctx.startActivity(browserIntent);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to open browser: " + e.getMessage());
        }
    }

    @PluginMethod
    public void startAndOpenAuth(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Android context unavailable");
            return;
        }

        try {
            stopServerInternal();

            serverSocket = new ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"));
            final int port = serverSocket.getLocalPort();
            running = true;

            final AssetManager assets = ctx.getAssets();
            acceptExecutor = Executors.newSingleThreadExecutor();
            clientExecutor = Executors.newCachedThreadPool();

            acceptExecutor.execute(() -> {
                while (running && serverSocket != null && !serverSocket.isClosed()) {
                    try {
                        Socket client = serverSocket.accept();
                        if (clientExecutor != null && !clientExecutor.isShutdown()) {
                            clientExecutor.execute(() -> handleClient(client, assets));
                        } else {
                            client.close();
                        }
                    } catch (IOException ignored) {
                        break;
                    }
                }
            });

            String authUrl = "http://localhost:" + port + "/?apkAuth=1";
            Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(authUrl));
            browserIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            browserIntent.setPackage("com.android.chrome");
            try {
                ctx.startActivity(browserIntent);
            } catch (Exception e) {
                browserIntent.setPackage(null);
                ctx.startActivity(browserIntent);
            }

            JSObject res = new JSObject();
            res.put("url", authUrl);
            res.put("port", port);
            call.resolve(res);
        } catch (Exception e) {
            stopServerInternal();
            call.reject("Failed to start local auth server: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stopAuthServer(PluginCall call) {
        stopServerInternal();
        call.resolve();
    }

    private void handleClient(Socket socket, AssetManager assets) {
        try (Socket s = socket) {
            s.setSoTimeout(10000);
            BufferedReader reader = new BufferedReader(
                    new InputStreamReader(s.getInputStream(), StandardCharsets.UTF_8)
            );
            String requestLine = reader.readLine();
            if (requestLine == null || requestLine.isEmpty()) return;

            String[] parts = requestLine.split(" ");
            if (parts.length < 2) return;
            String method = parts[0];
            String rawTarget = parts[1];

            // Drain HTTP headers
            String line;
            while ((line = reader.readLine()) != null && !line.isEmpty()) {
                // consume headers
            }

            int qIdx = rawTarget.indexOf('?');
            String path = qIdx >= 0 ? rawTarget.substring(0, qIdx) : rawTarget;
            if (path.isEmpty() || "/".equals(path)) {
                path = "/index.html";
            }

            if (path.contains("..") || path.contains("\\\\")) {
                writeResponse(s.getOutputStream(), "403 Forbidden", "text/plain", "Forbidden".getBytes(StandardCharsets.UTF_8));
                return;
            }

            String assetPath = "public" + (path.startsWith("/") ? path : "/" + path);
            byte[] body = readAsset(assets, assetPath);
            if (body == null && !path.contains(".")) {
                assetPath = "public/index.html";
                body = readAsset(assets, assetPath);
            }

            if (body == null) {
                writeResponse(s.getOutputStream(), "404 Not Found", "text/plain", "Not Found".getBytes(StandardCharsets.UTF_8));
                return;
            }

            if ("HEAD".equalsIgnoreCase(method)) {
                writeResponse(s.getOutputStream(), "200 OK", guessMimeType(assetPath), new byte[0]);
            } else {
                writeResponse(s.getOutputStream(), "200 OK", guessMimeType(assetPath), body);
            }
        } catch (Exception ignored) {
        }
    }

    private byte[] readAsset(AssetManager assets, String assetPath) {
        try (InputStream is = assets.open(assetPath);
             ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int len;
            while ((len = is.read(buf)) != -1) {
                baos.write(buf, 0, len);
            }
            return baos.toByteArray();
        } catch (IOException e) {
            return null;
        }
    }

    private String guessMimeType(String path) {
        String lower = path.toLowerCase();
        if (lower.endsWith(".html")) return "text/html; charset=utf-8";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript; charset=utf-8";
        if (lower.endsWith(".css")) return "text/css; charset=utf-8";
        if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/json; charset=utf-8";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        return "application/octet-stream";
    }

    private void writeResponse(OutputStream out, String status, String contentType, byte[] body) throws IOException {
        String headers = "HTTP/1.1 " + status + "\\r\\n"
                + "Content-Type: " + contentType + "\\r\\n"
                + "Content-Length: " + body.length + "\\r\\n"
                + "Cache-Control: no-store\\r\\n"
                + "Cross-Origin-Opener-Policy: same-origin-allow-popups\\r\\n"
                + "Connection: close\\r\\n\\r\\n";
        out.write(headers.getBytes(StandardCharsets.UTF_8));
        if (body.length > 0) {
            out.write(body);
        }
        out.flush();
    }

    private synchronized void stopServerInternal() {
        running = false;
        if (serverSocket != null) {
            try {
                serverSocket.close();
            } catch (Exception ignored) {
            }
            serverSocket = null;
        }
        if (acceptExecutor != null) {
            acceptExecutor.shutdownNow();
            acceptExecutor = null;
        }
        if (clientExecutor != null) {
            clientExecutor.shutdownNow();
            clientExecutor = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        stopServerInternal();
        super.handleOnDestroy();
    }
}
`;

  fs.writeFileSync(path.join(pkgDir, 'VoiceAlarmReceiver.java'), receiverCode, 'utf-8');
  fs.writeFileSync(path.join(pkgDir, 'VoiceAlertPlugin.java'), pluginCode, 'utf-8');
  fs.writeFileSync(path.join(pkgDir, 'AppUpdatePlugin.java'), appUpdatePluginCode, 'utf-8');
  fs.writeFileSync(path.join(pkgDir, 'LocalAuthServerPlugin.java'), localAuthServerPluginCode, 'utf-8');

  const mainActivityCode = `package ${pkgName};

import android.content.Intent;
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
    private void captureNotificationIntent(Intent intent) {
        if (intent != null && intent.hasExtra("toolhub_notif_kind")) {
            VoiceAlertPlugin.setPendingNotificationKind(intent.getStringExtra("toolhub_notif_kind"));
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureNotificationIntent(intent);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(VoiceAlertPlugin.class);
        registerPlugin(AppUpdatePlugin.class);
        registerPlugin(LocalAuthServerPlugin.class);
        super.onCreate(savedInstanceState);
        try {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                this.bridge.getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
            }
        } catch (Exception ignored) {
        }
        captureNotificationIntent(getIntent());
        EdgeToEdge.enable(
                this,
                SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT),
                SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT)
        );
        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets systemInsets = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets imeInsets = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                int bottomInset = Math.max(systemInsets.bottom, imeInsets.bottom);
                v.setPadding(systemInsets.left, systemInsets.top, systemInsets.right, bottomInset);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentView);
        }
    }
}
`;

  fs.writeFileSync(mainActivityPath, mainActivityCode, 'utf-8');
  console.log(`Updated ${mainActivityPath} with VoiceAlertPlugin, AppUpdatePlugin, LocalAuthServerPlugin & native status bar insets (package ${pkgName}).`);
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

  // Copy fixed signing keystore so every GitHub Actions build has the EXACT same signature
  // and Android allows 1-tap in-place APK updates without "gói xung đột" errors.
  const srcKeystore = path.join(ROOT, 'scripts/toolhub-debug.keystore');
  const destKeystore = path.join(ANDROID_DIR, 'app/toolhub-debug.keystore');
  if (fs.existsSync(srcKeystore)) {
    fs.copyFileSync(srcKeystore, destKeystore);
    if (!gradle.includes('toolhub-debug.keystore')) {
      gradle = gradle.replace(
        /buildTypes\s*\{/,
        `signingConfigs {
        debug {
            storeFile file('toolhub-debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }`
      );
    }
    console.log('Configured fixed signing keystore (toolhub-debug.keystore) for seamless in-place APK updates.');
  }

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
  const versionStr = pkg.version || '1.5.12';
  patchManifest();
  installNativeVoiceAlertPlugin();
  patchGradleVersion(versionStr);
  await generateAndroidIcons();
}

main().catch((err) => {
  console.error('Failed to prepare Android project:', err);
  process.exit(1);
});
