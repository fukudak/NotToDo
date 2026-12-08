(() => {
  const { host, app } = document.currentScript.dataset;
  if (location.hostname !== host) return;
  const measurement = 'https://bizibon-measurement.bizbon-8dc.workers.dev';
  const key = 'bizbon-analytics-consent';
  const sessionKey = key + '-session';
  const sessionWindow = 30 * 60 * 1000;
  const consent = document.createElement('details');
  consent.id = 'bizbon-analytics';
  consent.innerHTML = '<summary>利用状況の計測</summary><p>アプリの改善のため、閲覧した画面と利用状況を Google Analytics に送信します。入力内容は計測に使いません。</p><p><button type="button" data-choice="allow">許可する</button> <button type="button" data-choice="deny">許可しない</button></p><p role="status"></p>';
  document.body.append(consent);

  const notice = consent.querySelector('[role=status]');
  const allow = consent.querySelector('[data-choice=allow]');
  const deny = consent.querySelector('[data-choice=deny]');
  const validId = /^[1-9][0-9]{0,9}[.][1-9][0-9]{0,9}$/;
  let choice;
  try { choice = localStorage.getItem(key); }
  catch (error) { console.warn('計測設定を読み込めませんでした。', error); }
  consent.open = choice !== 'deny' && !validId.test(choice);

  let trackedPage;
  let screenStarted = performance.now();
  function record() {
    if (!validId.test(choice) || !navigator.onLine) return;
    const page = document.body.dataset.analyticsPage;
    if (!page || !/^[a-z]+$/.test(page) || trackedPage === page) return;

    const now = Date.now();
    let sessionId = Math.floor(now / 1000);
    try {
      const [lastId, lastSeen, lastClient] = (localStorage.getItem(sessionKey) ?? '').split(':');
      if (lastClient === choice && now >= Number(lastSeen) && now - Number(lastSeen) < sessionWindow) {
        sessionId = Number(lastId);
      }
      localStorage.setItem(sessionKey, [sessionId, now, choice].join(':'));
    } catch (error) {
      console.warn('利用状況の計測を保存できませんでした。', error);
      return;
    }

    const time = performance.now();
    const engagementMs = Math.min(sessionWindow, Math.max(1, Math.round(time - screenStarted)));
    screenStarted = time;
    trackedPage = page;
    fetch(measurement + '/collect/' + app + '/' + page, {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({clientId: choice, sessionId, engagementMs}),
      keepalive: true
    }).then(response => {
      if (!response.ok) console.warn('利用状況の計測を送信できませんでした。', response.status);
    }).catch(error => console.warn('利用状況の計測を送信できませんでした。', error));
  }

  function refresh() {
    allow.disabled = validId.test(choice);
    if (!allow.disabled) {
      trackedPage = undefined;
      screenStarted = performance.now();
    }
    deny.disabled = choice === 'deny';
    record();
  }

  function choose(accepted) {
    const next = accepted ? Array.from(crypto.getRandomValues(new Uint32Array(2)), value => value || 1).join('.') : 'deny';
    try {
      localStorage.setItem(key, next);
      if (!accepted) localStorage.removeItem(sessionKey);
    }
    catch (error) {
      notice.textContent = '設定を保存できませんでした。';
      console.warn('計測設定を保存できませんでした。', error);
      return;
    }
    choice = next;
    consent.open = false;
    notice.textContent = '';
    refresh();
  }

  allow.addEventListener('click', () => choose(true));
  deny.addEventListener('click', () => choose(false));
  addEventListener('online', record);
  addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    choice = event.newValue;
    refresh();
  });
  new MutationObserver(record).observe(document.body, {attributes: true, attributeFilter: ['data-analytics-page']});
  refresh();
})();
