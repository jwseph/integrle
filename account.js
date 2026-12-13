import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';
import { getDatabase, ref, get, update, runTransaction } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-database.js';

// Public web configuration shared with Daily Olympiad; no server credentials.
const app = initializeApp({
  apiKey: 'AIzaSyA3dzXCnpgVrwyqPBaSs3enW0l--B0SHiY',
  authDomain: 'dailyolympiad.firebaseapp.com',
  projectId: 'dailyolympiad',
  appId: '1:270259971896:web:6d9eca5a041cab875643cd',
  databaseURL: 'https://dailyolympiad-default-rtdb.firebaseio.com'
});
const auth = getAuth(app);
const database = getDatabase(app);
const progress = window.integrleProgress;
const button = document.getElementById('googleSignIn');
const status = document.getElementById('accountStatus');
let user = null;
let generation = 0;
let syncing = false;
let again = false;
let syncTimer;
function message(text = '') {
  status.textContent = text;
  status.hidden = !text;
}
function newer(a, b) {
  if (!a) return b;
  if (!b) return a;
  if (!!a.completed !== !!b.completed) return a.completed ? a : b;
  return a.updatedAt > b.updatedAt || (a.updatedAt === b.updatedAt && a.value >= b.value) ? a : b;
}
function applyRecords(records, reload = true) {
  const before = JSON.stringify(progress.read('expressionsByDay')[window.integrleActiveDay()] || null);
  const expressions = progress.read('expressionsByDay');
  for (const [path, record] of Object.entries(records)) {
    const [group, name] = path.split('/');
    try {
      const value = JSON.parse(record.value);
      if (group === 'expressionsByDay' && (Array.isArray(value) || (value && typeof value === 'object' && value.expressions))) expressions[name] = value;
      if (group === 'preferences' && typeof value === 'boolean') {
        localStorage.setItem(progress.key(name), String(value));
        if (name === 'darkTheme') window.applyDarkTheme(value);
        if (name === 'howToPlaySeen' && value) {
          localStorage.setItem('integrle:howToPlaySeen', 'true');
        }
      }
    } catch {}
  }
  localStorage.setItem(progress.key('expressionsByDay'), JSON.stringify(expressions));
  const after = JSON.stringify(expressions[window.integrleActiveDay()] || null);
  const day = window.integrleActiveDay();
  if (reload && before !== after && window.integrleEditingDay?.() !== day) window.loadDay(day);
}

function refresh() {
  window.getStatisticsArray();
}

async function sync() {
  if (!user) return;
  if (syncing) { again = true; return; }
  const current = generation;
  const userPath = `integrle/users/${user.uid}`;
  const daysRef = ref(database, `${userPath}/daysCompleted`);
  syncing = true;
  try {
    const snapshot = await get(ref(database, userPath));
    if (current !== generation) return;
    const remoteData = snapshot.val() || {};
    if (remoteData.preferences?.howToPlaySeen?.value === 'true') window.integrleDismissAutoHelp?.();
    const records = progress.migrate();
    const remote = progress.normalize(remoteData.daysCompleted || {});
    const local = progress.normalize(progress.read('daysCompleted'));
    const missing = Object.fromEntries(Object.entries(local).filter(([day]) => !remote[day]));
    localStorage.setItem(progress.key('daysCompleted'), JSON.stringify({ ...remote, ...local }));
    refresh();
    const remoteRecords = {};
    for (const group of ['expressionsByDay', 'preferences']) {
      for (const [name, record] of Object.entries(remoteData[group] || {})) remoteRecords[`${group}/${name}`] = group === 'expressionsByDay' && remote[name] ? { ...record, completed: true } : record;
    }
    const merged = { ...records };
    for (const [path, record] of Object.entries(remoteRecords)) merged[path] = newer(merged[path], record);
    localStorage.setItem(progress.key('syncRecords'), JSON.stringify(merged));
    applyRecords(merged);
    if (Object.keys(missing).length) await update(daysRef, missing);
    if (current !== generation) return;
    for (const path of new Set([...Object.keys(records), ...Object.keys(remoteRecords)])) {
      if (current !== generation) return;
      const localRecord = records[path];
      const remoteRecord = remoteRecords[path];
      let winner = newer(localRecord, remoteRecord);
      if (localRecord && winner === localRecord && JSON.stringify(localRecord) !== JSON.stringify(remoteRecord)) {
        // Resolve against the latest server value, including edits from another device.
        const result = await runTransaction(ref(database, `${userPath}/${path}`), existing => newer(localRecord, existing && (remoteRecord?.completed ? { ...existing, completed: true } : existing)), { applyLocally: false });
        winner = result.snapshot.val();
      }
      if (current !== generation) return;
      const latest = progress.read('syncRecords');
      latest[path] = newer(latest[path], winner);
      localStorage.setItem(progress.key('syncRecords'), JSON.stringify(latest));
    }
    applyRecords(progress.read('syncRecords'));
    message();
  } catch {
    if (current === generation) message('Sync failed. Saved on this device.');
  } finally {
    syncing = false;
    if (again) { again = false; void sync(); }
    else if (current === generation) window.integrleLoading?.accountReady();
  }
}

button.addEventListener('click', async () => {
  button.disabled = true;
  try {
    if (user) await signOut(auth);
    else await signInWithPopup(auth, new GoogleAuthProvider());
  } catch (error) {
    message(error.code === 'auth/unauthorized-domain'
      ? 'This website domain must be authorized in Firebase Authentication.'
      : error.code === 'auth/popup-blocked'
        ? 'Allow popups for this site, then try signing in again.'
        : 'Sign-in was not completed. Please try again.');
  } finally { button.disabled = false; }
});

function mergeGuestProgress() {
  const guestDays = progress.guestDays();
  const accountDays = progress.normalize(progress.read('daysCompleted'));
  const records = progress.migrate();
  let guestRecords = {};
  try { guestRecords = JSON.parse(localStorage.getItem('syncRecords')) || {}; } catch {}
  for (const [path, record] of Object.entries(guestRecords)) {
    const day = path.startsWith('expressionsByDay/') ? path.split('/')[1] : null;
    const guest = day && guestDays[day] ? { ...record, completed: true } : record;
    records[path] = newer(records[path], guest);
  }
  progress.write('syncRecords', records);
  progress.write('daysCompleted', { ...accountDays, ...guestDays });
}

onAuthStateChanged(auth, async nextUser => {
  const previousUid = progress.currentUser?.() || null;
  const before = JSON.stringify(progress.read('expressionsByDay')[window.integrleActiveDay()] || null);
  progress.migrate();
  generation++;
  user = nextUser;
  progress.select(user?.uid || null);
  if (user) mergeGuestProgress();
  button.disabled = false;
  button.textContent = user ? 'Sign out' : 'Sign in with Google';
  button.title = user?.email || '';
  message();
  window.applyDarkTheme(localStorage.getItem(progress.key('darkTheme')) === 'true');
  applyRecords(progress.migrate(), false);
  refresh();
  // Clear the previous account's calculator state when switching accounts.
  const after = JSON.stringify(progress.read('expressionsByDay')[window.integrleActiveDay()] || null);
  const day = window.integrleActiveDay();
  if (previousUid !== (user?.uid || null) || (before !== after && window.integrleEditingDay?.() !== day)) window.loadDay(day);
  await sync();
  if (!user) window.integrleLoading?.accountReady();
});

window.addEventListener('integrle-progress', () => {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => void sync(), 600);
});
window.addEventListener('online', () => void sync());
window.addEventListener('storage', event => {
  if (['daysCompleted', 'syncRecords'].some(name => event.key === progress.key(name))) { refresh(); void sync(); }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void sync();
});
