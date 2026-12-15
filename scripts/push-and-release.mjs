import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function run(cmd) {
  console.log(`\n> ${cmd}`);
  return execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
}

function bumpVersion(current, kind = 'patch') {
  const [major = 1, minor = 0, patch = 0] = String(current || '1.0.0')
    .replace(/^v/i, '')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);

  if (kind === 'major') return `${major + 1}.0.0`;
  if (kind === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

function main() {
  const bumpKind = process.argv[2] || 'patch';
  const customMessage = process.argv.slice(3).join(' ').trim();

  const pkgPath = path.join(ROOT, 'package.json');
  const versionJsonPath = path.join(ROOT, 'public/version.json');

  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
  const prevVersion = pkg.version || '1.5.0';
  const nextVersion = bumpVersion(prevVersion, bumpKind);

  pkg.version = nextVersion;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf-8');

  const notes =
    customMessage ||
    `Cập nhật ToolHub v${nextVersion} — tối ưu thông báo Android và giao diện Soft Glass.`;

  fs.writeFileSync(
    versionJsonPath,
    JSON.stringify(
      {
        version: nextVersion,
        releasedAt: new Date().toISOString(),
        notes
      },
      null,
      2
    ) + '\n',
    'utf-8'
  );

  console.log(`Updated version: v${prevVersion} -> v${nextVersion}`);

  run('git add -A');
  run(`git commit -m "chore(release): v${nextVersion} - ${notes.replace(/"/g, "'")}"`);
  run(`git tag -a v${nextVersion} -m "ToolHub v${nextVersion}"`);
  run('git push');
  run('git push --tags');

  console.log(
    `\nDone! Pushed v${nextVersion} to GitHub. GitHub Actions will now build ToolHub-v${nextVersion}.apk and notify users in-app.`
  );
}

main();
