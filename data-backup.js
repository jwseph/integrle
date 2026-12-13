window.integrleBackup = {
  exportData() {
    const progress = window.integrleProgress;
    return {
      app: 'integrle', version: 1,
      daysCompleted: progress.normalize(progress.read('daysCompleted')),
      records: progress.migrate()
    };
  },
  importData(data) {
    const object = value => value && typeof value === 'object' && !Array.isArray(value);
    const date = /^\d{4}-\d{2}-\d{2}$/;
    if (!object(data) || data.app !== 'integrle' || data.version !== 1 ||
        !object(data.daysCompleted) || !object(data.records)) throw Error('Invalid Integrle backup.');
    for (const [day, value] of Object.entries(data.daysCompleted)) {
      if (!date.test(day) || typeof value !== 'boolean') throw Error('Invalid completion data.');
    }
    // Validate the entire file before changing any stored data.
    for (const [path, record] of Object.entries(data.records)) {
      if (!/^(expressionsByDay\/\d{4}-\d{2}-\d{2}|preferences\/(darkTheme|howToPlaySeen))$/.test(path) ||
          !object(record) || typeof record.value !== 'string' || record.value.length > 100000 ||
          !Number.isFinite(record.updatedAt) || record.updatedAt <= 0 ||
          (record.completed !== undefined && typeof record.completed !== 'boolean')) throw Error('Invalid saved data.');
      const value = JSON.parse(record.value);
      if (path.startsWith('preferences/')) {
        if (typeof value !== 'boolean') throw Error('Invalid preference.');
      } else {
        const list = Array.isArray(value) ? value : value?.expressions?.list;
        if (!Array.isArray(list) || list.some(item => !object(item) || typeof item.id !== 'string')) throw Error('Invalid calculator data.');
      }
    }
    const progress = window.integrleProgress;
    const records = progress.migrate();
    for (const [path, record] of Object.entries(data.records)) {
      const incoming = { value: record.value, updatedAt: record.updatedAt };
      if (path.startsWith('expressionsByDay/')) incoming.completed = !!record.completed || data.daysCompleted[path.split('/')[1]] === true;
      const existing = records[path];
      const wins = !existing || (incoming.completed && !existing.completed) ||
        (!!incoming.completed === !!existing.completed && (incoming.updatedAt > existing.updatedAt ||
          (incoming.updatedAt === existing.updatedAt && incoming.value > existing.value)));
      if (wins) records[path] = incoming;
    }
    const days = { ...progress.normalize(progress.read('daysCompleted')), ...progress.normalize(data.daysCompleted) };
    const expressions = progress.read('expressionsByDay');
    for (const [path, record] of Object.entries(records)) {
      const [group, name] = path.split('/');
      if (group === 'expressionsByDay') expressions[name] = JSON.parse(record.value);
      else if (group === 'preferences') {
        localStorage.setItem(progress.key(name), record.value);
        if (name === 'darkTheme') window.applyDarkTheme(JSON.parse(record.value));
        if (name === 'howToPlaySeen' && record.value === 'true') localStorage.setItem('integrle:howToPlaySeen', 'true');
      }
    }
    progress.write('syncRecords', records);
    progress.write('expressionsByDay', expressions);
    progress.write('daysCompleted', days);
    window.getStatisticsArray();
    window.loadDay(window.integrleActiveDay());
  }
};

document.getElementById('exportData').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(integrleBackup.exportData(), null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `integrle-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
const importFile = document.getElementById('importDataFile');
document.getElementById('importData').addEventListener('click', () => importFile.click());
importFile.addEventListener('change', async () => {
  const file = importFile.files[0];
  if (!file) return;
  const status = document.getElementById('backupStatus');
  const account = window.integrleProgress.key('daysCompleted');
  try {
    if (file.size > 20 * 1024 * 1024) throw Error('Backup must be smaller than 20 MB.');
    const data = JSON.parse(await file.text());
    if (account !== window.integrleProgress.key('daysCompleted')) throw Error('Account changed. Import again.');
    integrleBackup.importData(data);
    status.textContent = 'Data imported.';
  } catch (error) {
    status.textContent = error instanceof SyntaxError ? 'Invalid JSON file.' : error.message;
  }
  status.hidden = false;
  importFile.value = '';
});
