// Site owners run the commands as root, while the service runs under its own account and must be able
// to read every file they make. So root continues as the owner of this folder, before any file is
// opened. Call it first in a script that is started from the command line.
const fs = require('node:fs');

function stop() {
  console.error('請用 root 執行。先輸入 sudo -i 切換，再回到這個資料夾。\nRun this as root. Switch with sudo -i, then return to this folder.');
  process.exit(1);
}

function accessible(file, mode) {
  try { fs.accessSync(file, mode); return true; } catch { return false; }
}

module.exports = function useServiceAccount({ write = false } = {}) {
  if (!process.getuid) return; // Windows
  if (process.getuid() !== 0) {
    if ((fs.existsSync('.env') && !accessible('.env', fs.constants.R_OK)) || (write && !accessible('.', fs.constants.W_OK))) stop();
    return;
  }
  const folder = fs.statSync('.');
  if (folder.uid === 0) return;
  const [name, , , group, , home] = fs.readFileSync('/etc/passwd', 'utf8').split('\n').map((line) => line.split(':')).find((fields) => Number(fields[2]) === folder.uid) || [];
  const gid = name ? Number(group) : folder.gid;
  // The user ID goes last: without root the groups can no longer be changed.
  if (name) process.initgroups(name, gid); else process.setgroups([gid]);
  process.setgid(gid);
  process.setuid(folder.uid);
  if (name) Object.assign(process.env, { HOME: home, USER: name, LOGNAME: name });
};
