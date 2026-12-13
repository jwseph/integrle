// Guest keys remain unchanged; signed-in data is isolated by Firebase UID.
window.integrleProgress = (() => {
  let uid = localStorage.getItem('integrle:activeUid') || null;
  const key = name => uid ? `integrle:${uid}:${name}` : name;
  function read(name) {
    try { return JSON.parse(localStorage.getItem(key(name))) || {}; }
    catch { return {}; }
  }
  function write(name, value) {
    const serialized = JSON.stringify(value);
    if (localStorage.getItem(key(name)) === serialized) return;
    localStorage.setItem(key(name), serialized);
    window.dispatchEvent(new Event('integrle-progress'));
  }
  function saveRecord(path, value) {
    const records = read('syncRecords');
    const encoded = JSON.stringify(value);
    if (records[path]?.value === encoded) return;
    records[path] = { value: encoded, updatedAt: Math.max(Date.now(), (records[path]?.updatedAt || 0) + 1) };
    write('syncRecords', records);
  }
  function migrate() {
    const records = read('syncRecords');
    const expressions = read('expressionsByDay');
    try {
      const day = localStorage.getItem(key('expressionsDay'));
      if (day && !expressions[day]) expressions[day] = JSON.parse(localStorage.getItem(key('expressions')));
    } catch {}
    for (const [day, value] of Object.entries(expressions)) {
      if (value && !records[`expressionsByDay/${day}`]) records[`expressionsByDay/${day}`] = { value: JSON.stringify(value), updatedAt: 1 };
    }
    const completed = normalize(read('daysCompleted'));
    for (const [path, record] of Object.entries(records)) {
      if (path.startsWith('expressionsByDay/') && completed[path.split('/')[1]]) record.completed = true;
    }
    for (const [name, storageKey] of [['darkTheme', key('darkTheme')], ['howToPlaySeen', uid ? key('howToPlaySeen') : 'integrle:howToPlaySeen']]) {
      const value = localStorage.getItem(storageKey) ?? (name === 'howToPlaySeen' ? localStorage.getItem('integrle:howToPlaySeen') : null);
      if (value !== null && !records[`preferences/${name}`]) records[`preferences/${name}`] = { value: value === 'true' ? 'true' : 'false', updatedAt: 1 };
    }
    localStorage.setItem(key('syncRecords'), JSON.stringify(records));
    return records;
  }
  function normalize(days) {
    const result = {};
    const legacy = {};
    for (const [day, completed] of Object.entries(days)) {
      if (completed !== true) continue;
      if (/^\d{4}-\d{2}-\d{2}$/.test(day)) result[day] = true;
      else legacy[day] = true;
    }
    if (!Object.keys(legacy).length) return result;
    // Convert the legacy locale-formatted keys using the same dates as Stats.
    for (let i = 0; i < 365 * 10; i++) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      if (days[day] === true || days[date.toLocaleDateString()] === true) result[day] = true;
    }
    return result;
  }
  return {
    read, write, key, normalize, saveRecord, migrate,
    currentUser() { return uid; },
    select(userId) { uid = userId; localStorage.setItem('integrle:activeUid', uid || ''); },
    guestDays() {
      try { return normalize(JSON.parse(localStorage.getItem('daysCompleted')) || {}); }
      catch { return {}; }
    }
  };
})();
