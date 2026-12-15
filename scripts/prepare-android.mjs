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

  if (missingLines.length > 0) {
    xml = xml.replace(
      /<application\b/,
      `${missingLines.join('\n')}\n\n    <application`
    );
    fs.writeFileSync(MANIFEST_PATH, xml, 'utf-8');
    console.log(`Patched AndroidManifest.xml with ${missingLines.length} notification permissions.`);
  } else {
    console.log('AndroidManifest.xml already contains all notification permissions.');
  }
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
  const versionStr = pkg.version || '1.5.0';
  patchManifest();
  patchGradleVersion(versionStr);
  await generateAndroidIcons();
}

main().catch((err) => {
  console.error('Failed to prepare Android project:', err);
  process.exit(1);
});
