// log-triage paneli. Log ve model metni güvenilmezdir: her şey textContent ile yazılır, HTML olarak basılmaz.

const TEXT = {
  tr: {
    nav: { findings: 'Bulgular', containers: "Container'lar" },
    allGood: 'Açık sorun yok',
    open: (n) => `${n} açık sorun`,
    watching: (n) => `${n} container izleniyor.`,
    lastScan: (t) => `Son tarama ${t}.`,
    noScan: 'Henüz tarama yapılmadı.',
    nextScan: (t) => `Sıradaki tarama ${t}.`,
    scanNow: 'Şimdi tara',
    scanning: 'Taranıyor…',
    scanStarted: 'Tarama başladı. Bulgular geldikçe burada görünecek.',
    dockerError: "Docker'a ulaşılamıyor. docker-proxy container'ının çalıştığını kontrol edin.",
    modelError: 'Son inceleme tamamlanamadı. Model hatasıysa API anahtarını ve kullanım limitini kontrol edin.',
    severity: { critical: 'Kritik', warning: 'Uyarı' },
    fixed: 'Düzeldi',
    quiet: 'Şu an görünmüyor',
    closed: 'Kapandı',
    openList: 'Açık',
    closedList: 'Kapanan',
    noiseList: 'Gürültü sayılan',
    calendarTitle: 'Günlük durum',
    calendarHint: 'Son bir yıl. Bir güne tıklayınca o günün sorunları açılır, kapananlar ve gürültü sayılanlar dahil.',
    legend: { none: 'Sorun yok', warning: 'Uyarı', critical: 'Kritik', noise: 'Yalnız gürültü' },
    dayLabel: (date, n, noise) => [`${date}: ${n ? `${n} sorun` : 'sorun yok'}`, noise && `${noise} gürültü`].filter(Boolean).join(', '),
    dayEmpty: 'Bu gün sorun görülmedi.',
    shownAbove: (n) => `Bu gün görülen ${n} açık sorun yukarıda.`,
    hideDay: 'Listeyi gizle',
    emptyOpen: 'Bütün container\'lar çalışıyor. Yeni bir sorun çıkınca burada görünecek.',
    why: 'Neden',
    evidence: 'Logdaki kanıt',
    next: 'Ne yapmalı',
    compose: 'docker-compose önerisi',
    composeHint: 'Yalnız öneri, uygulanmadı. Kendi dosyanıza eklemeden önce kontrol edin.',
    copy: 'Kopyala',
    copied: 'Kopyalandı.',
    restart: 'Yeniden başlatma',
    restartOutcome: {
      fixed: (t) => `Agent ${t} yeniden başlattı, servis düzeldi.`,
      persists: (t) => `Agent ${t} yeniden başlattı ama sorun sürüyor. Bu olay için bir daha denemeyecek.`,
    },
    restartSkipped: {
      fails_at_startup: 'Agent yeniden başlatmadı: aynı neden servisi açılışta yine durdururdu.',
      would_lose_data: 'Agent yeniden başlatmadı: yalnız bellekte duran veri kaybolurdu. Nedeni gidermeden siz de yeniden başlatmayın.',
      cause_elsewhere: 'Agent yeniden başlatmadı: önce başka bir servisin düzelmesi gerekiyor.',
      not_needed: 'Agent yeniden başlatmadı: servis ayakta ve yeniden başlatmak sorunu çözmezdi.',
    },
    causedBy: 'Asıl neden',
    affects: 'Buna bağlı sorunlar',
    steps: 'Agent adımları',
    close: 'Olayı kapat',
    closeDone: 'Olay kapatıldı. Container hâlâ bozuksa bir sonraki kontrolde yeniden incelenir.',
    noise: 'Bu gürültü',
    noiseDone: 'Not alındı. Agent bunu sonraki incelemelerde bilecek.',
    noisy: 'Gürültü',
    notNoise: 'Gürültü değil',
    notNoiseDone: 'İşaret kaldırıldı. Agent bu bulguyu yeniden raporlayabilir.',
    containersTitle: "Container'lar",
    containersHint:
      'Yeniden başlatma izni verdiğiniz container bozulursa agent onu olay başına en fazla bir kez yeniden başlatır ve sonrasını kontrol eder.',
    col: { container: 'Container', state: 'Durum', mode: 'Bozulunca', inspected: 'Son inceleme' },
    mode: { report: 'Yalnız raporla', restart: 'Yeniden başlat' },
    modeSaved: (name, mode) => `${name}: ${mode === 'restart' ? 'yeniden başlatma izni verildi' : 'yalnız raporlanacak'}.`,
    states: { running: 'Çalışıyor', exited: 'Durdu', restarting: 'Sürekli yeniden başlıyor', paused: 'Duraklatıldı', created: 'Başlatılmadı', dead: 'Ölü' },
    hasProblem: 'sorun var',
    never: 'Henüz yok',
    notes: 'Gürültü notları',
    notesHint: 'Agent bu bulguları bilinen gürültü sayar. Not yanlışsa silin.',
    remove: 'Sil',
    removed: 'Not silindi.',
    stepsTitle: (name) => `${name} için agent adımları`,
    stepsHint: 'Son 10 inceleme, en yenisi üstte.',
    noRuns: 'Bu container henüz incelenmedi.',
    noTools: 'Agent log özetini yeterli buldu, ek sorgu yapmadı.',
    given: 'Agent\'a verilen metin',
    denied: 'Hook geri çevirdi',
    answer: 'Yanıt',
    input: 'Girdi',
    output: 'Çıktı',
    error: 'Hata',
    tokens: (i, o) => `${i} girdi, ${o} çıktı token`,
    cost: (c) => `${c} dolar (tahmini)`,
    seconds: (s) => `${s} sn`,
    kind: { scan: 'Günlük tarama', check: 'Durum kontrolü' },
    failed: 'İşlem yapılamadı',
    offline: 'Panel sunucusuna ulaşılamıyor.',
    loginTitle: 'Panele giriş',
    password: 'Parola',
    passwordHint: 'Kurulumda PANEL_PASSWORD ile verdiğiniz parola.',
    wrongPassword: 'Parola yanlış.',
    signIn: 'Giriş yap',
    signOut: 'Çıkış yap',
  },
  en: {
    nav: { findings: 'Findings', containers: 'Containers' },
    allGood: 'No open problems',
    open: (n) => `${n} open ${n === 1 ? 'problem' : 'problems'}`,
    watching: (n) => `Watching ${n} containers.`,
    lastScan: (t) => `Last scan ${t}.`,
    noScan: 'No scan yet.',
    nextScan: (t) => `Next scan ${t}.`,
    scanNow: 'Scan now',
    scanning: 'Scanning…',
    scanStarted: 'Scan started. Findings will appear here as they arrive.',
    dockerError: 'Docker cannot be reached. Check that the docker-proxy container is running.',
    modelError: 'The last inspection did not finish. If it is a model error, check the API key and usage limit.',
    severity: { critical: 'Critical', warning: 'Warning' },
    fixed: 'Recovered',
    quiet: 'Not seen right now',
    closed: 'Closed',
    openList: 'Open',
    closedList: 'Closed',
    noiseList: 'Marked as noise',
    calendarTitle: 'Daily health',
    calendarHint: 'The past year. Click a day to see its problems, including closed ones and those marked as noise.',
    legend: { none: 'No problems', warning: 'Warning', critical: 'Critical', noise: 'Noise only' },
    dayLabel: (date, n, noise) =>
      [`${date}: ${n ? `${n} ${n === 1 ? 'problem' : 'problems'}` : 'no problems'}`, noise && `${noise} noise`].filter(Boolean).join(', '),
    dayEmpty: 'No problems were seen on this day.',
    shownAbove: (n) => `${n} open ${n === 1 ? 'problem' : 'problems'} seen on this day ${n === 1 ? 'is' : 'are'} listed above.`,
    hideDay: 'Hide list',
    emptyOpen: 'All containers are working. New problems will appear here.',
    why: 'Why',
    evidence: 'Evidence from the log',
    next: 'What to do',
    compose: 'docker-compose suggestion',
    composeHint: 'A suggestion only, nothing was changed. Review it before adding it to your file.',
    copy: 'Copy',
    copied: 'Copied.',
    restart: 'Restart',
    restartOutcome: {
      fixed: (t) => `The agent restarted it ${t} and the service recovered.`,
      persists: (t) => `The agent restarted it ${t} but the problem remains. It will not try again for this incident.`,
    },
    restartSkipped: {
      fails_at_startup: 'The agent did not restart it: the same cause would stop it again at startup.',
      would_lose_data: 'The agent did not restart it: data held only in memory would be lost. Do not restart it yourself before fixing the cause.',
      cause_elsewhere: 'The agent did not restart it: another service has to be fixed first.',
      not_needed: 'The agent did not restart it: the service is up and a restart would not solve this.',
    },
    causedBy: 'Root cause',
    affects: 'Problems caused by this',
    steps: 'Agent steps',
    close: 'Close incident',
    closeDone: 'Incident closed. If the container is still broken, the next check will inspect it again.',
    noise: 'This is noise',
    noiseDone: 'Noted. The agent will know this in future inspections.',
    noisy: 'Noise',
    notNoise: 'Not noise',
    notNoiseDone: 'Mark removed. The agent may report this finding again.',
    containersTitle: 'Containers',
    containersHint:
      'If a container you allow to be restarted breaks, the agent restarts it at most once per incident and checks the result.',
    col: { container: 'Container', state: 'State', mode: 'When it breaks', inspected: 'Last inspected' },
    mode: { report: 'Report only', restart: 'Restart' },
    modeSaved: (name, mode) => `${name}: ${mode === 'restart' ? 'restart allowed' : 'report only'}.`,
    states: { running: 'Running', exited: 'Stopped', restarting: 'Restarting in a loop', paused: 'Paused', created: 'Not started', dead: 'Dead' },
    hasProblem: 'has a problem',
    never: 'Not yet',
    notes: 'Noise notes',
    notesHint: 'The agent treats these findings as known noise. Delete a note if it is wrong.',
    remove: 'Delete',
    removed: 'Note deleted.',
    stepsTitle: (name) => `Agent steps for ${name}`,
    stepsHint: 'Last 10 inspections, newest first.',
    noRuns: 'This container has not been inspected yet.',
    noTools: 'The log summary was enough, the agent made no further queries.',
    given: 'What the agent was given',
    denied: 'Sent back by a hook',
    answer: 'Answer',
    input: 'Input',
    output: 'Output',
    error: 'Error',
    tokens: (i, o) => `${i} input, ${o} output tokens`,
    cost: (c) => `$${c} (estimate)`,
    seconds: (s) => `${s} s`,
    kind: { scan: 'Daily scan', check: 'State check' },
    failed: 'That did not work',
    offline: 'The panel server cannot be reached.',
    loginTitle: 'Sign in to the panel',
    password: 'Password',
    passwordHint: 'The password you set as PANEL_PASSWORD during setup.',
    wrongPassword: 'Wrong password.',
    signIn: 'Sign in',
    signOut: 'Sign out',
  },
};

let lang = localStorage.getItem('lang') ?? (navigator.language.startsWith('tr') ? 'tr' : 'en');
const t = () => TEXT[lang];

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const ICONS = {
  critical: 'M8 1 15 14H1Z',
  warning: 'M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1Z',
  good: 'M2 8.5 6 12.5 14 4',
  quiet: 'M3 8h10',
};
function icon(kind) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[kind]);
  const solid = kind === 'critical' || kind === 'warning';
  path.setAttribute('fill', solid ? `var(--${kind})` : 'none');
  if (!solid) {
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-linecap', 'round');
  }
  svg.append(path);
  return svg;
}
const status = (kind, label) => h('span', { class: `status ${kind}` }, icon(kind), label);

function ago(at) {
  const seconds = (at - Date.now()) / 1000;
  const format = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  for (const [unit, size] of [['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  }
  return format.format(0, 'minute');
}
const when = (at) => h('time', { datetime: new Date(at).toISOString(), title: new Date(at).toLocaleString(lang) }, ago(at));
const number = (n, digits = 0) => n.toLocaleString(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits });

let toastTimer;
function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.textContent = ''), 6000);
}

async function api(path, body) {
  const res = await fetch(path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
  return data;
}
async function act(path, body, done) {
  try {
    await api(path, body);
    toast(done);
  } catch (e) {
    toast(`${t().failed}: ${e.message}`);
  }
  await refresh(true);
}

// --- Giriş ---

let session = null; // oturum açılana kadar boş, menü de görünmez

function loginView() {
  const input = h('input', { id: 'password', type: 'password', autocomplete: 'current-password', required: true, 'aria-describedby': 'password-hint' });
  const button = h('button', { class: 'primary' }, t().signIn);
  const error = h('p', { class: 'error', role: 'alert' });
  const submit = async (event) => {
    event.preventDefault();
    button.disabled = true;
    error.textContent = '';
    try {
      await api('/api/login', { password: input.value });
      await refresh(true);
      document.getElementById('view').focus({ preventScroll: true });
    } catch (e) {
      error.textContent = e.status === 401 ? t().wrongPassword : e.status ? `${t().failed}: ${e.message}` : t().offline;
      button.disabled = false;
      input.select();
    }
  };
  return h(
    'form',
    { class: 'login', onsubmit: submit },
    h('h1', {}, t().loginTitle),
    h('div', {}, h('label', { for: 'password' }, t().password), input, h('p', { class: 'hint', id: 'password-hint' }, t().passwordHint)),
    error,
    button,
  );
}

function showLogin() {
  session = null;
  shown = 'login';
  chrome();
  document.getElementById('view').replaceChildren(loginView());
  document.getElementById('password').focus();
}

// --- Bulgular ---

const opened = new Set(); // açık ayrıntılar yenilemede kapanmasın

function findingBody(f) {
  return [
    h('p', {}, f.explanation[lang]),
    h('section', {}, h('h3', {}, t().evidence), f.evidence.map((line) => h('pre', {}, line))),
    h('section', {}, h('h3', {}, t().next), h('p', {}, f.suggestion[lang])),
    f.compose_suggestion &&
      h(
        'section',
        {},
        h('h3', {}, t().compose),
        h('pre', {}, f.compose_suggestion),
        h(
          'div',
          { class: 'actions' },
          // Tarayıcı panoyu yalnız localhost ve HTTPS'te açar
          navigator.clipboard && h(
            'button',
            {
              type: 'button',
              onclick: () => navigator.clipboard.writeText(f.compose_suggestion).then(() => toast(t().copied), () => toast(t().failed)),
            },
            t().copy,
          ),
          h('span', { class: 'hint' }, t().composeHint),
        ),
      ),
  ];
}

function incidentStatus(i) {
  if (i.closed_at) return ['quiet', i.noise ? t().noisy : t().closed];
  if (i.restart_outcome === 'fixed') return ['good', t().fixed];
  if (!i.active) return ['quiet', t().quiet];
  const severity = i.findings.some((f) => f.severity === 'critical') ? 'critical' : 'warning';
  return [severity, t().severity[severity]];
}

function incidentCard(i, all, nested = false) {
  const root = all.find((x) => x.id === i.root_id);
  const affected = all.filter((x) => x.root_id === i.id && !x.closed_at);
  const restart = i.restart_outcome
    ? t().restartOutcome[i.restart_outcome](ago(i.restarted_at))
    : i.restart_skipped && t().restartSkipped[i.restart_skipped];
  const link = (x) => h('p', {}, h('a', { href: `#/incident/${x.id}` }, x.container), ': ', x.findings[0].title[lang]);
  const [kind, label] = incidentStatus(i);
  return h(
    'details',
    {
      class: `incident ${kind}`,
      open: opened.has(i.id),
      ontoggle: (e) => (e.target.open ? opened.add(i.id) : opened.delete(i.id)),
    },
    h(
      'summary',
      { 'data-key': `incident-${i.id}` },
      status(kind, label),
      h('span', { class: 'title' }, i.findings[0].title[lang]),
      when(i.last_seen_at),
      h('span', { class: 'where' }, i.container, affected.length > 0 && `, ${t().affects.toLocaleLowerCase(lang)}: ${affected.map((x) => x.container).join(', ')}`),
    ),
    h(
      'div',
      { class: 'body' },
      i.root_id && h('section', {}, h('h3', {}, t().causedBy), !nested && root && link(root), h('p', {}, i.root_reason?.[lang])),
      i.findings.map((f, n) => [n > 0 && h('h2', {}, f.title[lang]), ...findingBody(f)]),
      restart && h('section', {}, h('h3', {}, t().restart), h('p', {}, restart)),
      affected.length > 0 && h('section', {}, h('h3', {}, t().affects), h('div', { class: 'list' }, affected.map((x) => incidentCard(x, all, true)))),
      h(
        'div',
        { class: 'actions' },
        !i.closed_at && h('button', { type: 'button', onclick: () => act(`/api/incidents/${i.id}/close`, {}, t().closeDone) }, t().close),
        !i.closed_at && h('button', { type: 'button', onclick: () => act(`/api/incidents/${i.id}/noise`, {}, t().noiseDone) }, t().noise),
        i.noise && h('button', { type: 'button', onclick: () => act(`/api/incidents/${i.id}/noise/undo`, {}, t().notNoiseDone) }, t().notNoise),
        h('a', { href: `#/steps/${encodeURIComponent(i.container)}` }, t().steps),
      ),
    ),
  );
}

function findingsView(s, day) {
  const isOpen = (i) => !i.closed_at && i.active;
  const open = s.incidents.filter(isOpen);
  // Başka bir sorunun sonucu olanlar asıl nedenin kartında görünür
  const roots = open.filter((i) => !open.some((x) => x.id === i.root_id));
  const order = { critical: 0, warning: 1 };
  const rank = (i) => Math.min(...i.findings.map((f) => order[f.severity]));
  roots.sort((a, b) => rank(a) - rank(b) || b.last_seen_at - a.last_seen_at);
  const facts = [
    t().watching(s.containers.length),
    s.lastScanAt ? t().lastScan(ago(s.lastScanAt)) : t().noScan,
    s.nextScanAt && t().nextScan(ago(s.nextScanAt)),
  ];
  return [
    h(
      'div',
      { class: 'head' },
      h(
        'div',
        {},
        h('h1', { class: 'summary' }, icon(roots.length ? incidentStatus(roots[0])[0] : 'good'), open.length ? t().open(roots.length) : t().allGood),
        h('p', {}, facts.filter(Boolean).join(' ')),
      ),
      h(
        'button',
        { type: 'button', class: 'primary', 'data-key': 'scan', disabled: s.scanning, onclick: () => act('/api/scan', {}, t().scanStarted) },
        s.scanning ? t().scanning : t().scanNow,
      ),
    ),
    roots.length
      ? h('section', { class: 'list', 'aria-label': t().openList }, roots.map((i) => incidentCard(i, s.incidents)))
      : h('p', { class: 'empty' }, t().emptyOpen),
    calendar(s.history, day?.key),
    day && dayView(day.key, day.incidents, new Set(open.map((i) => i.id))),
  ];
}

// --- Günlük durum takvimi ---

const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseDay = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const startOfDay = (at) => parseDay(dayKey(new Date(at)));
const nextDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);

// Her günde görülen olay sayısı. Birkaç gün süren olay her gününde sayılır.
function dayCounts(history, first) {
  const days = new Map();
  for (const i of history) {
    for (let d = startOfDay(Math.max(i.from, first.getTime())); d.getTime() <= i.to; d = nextDay(d)) {
      const c = days.get(dayKey(d)) ?? { critical: 0, warning: 0, noise: 0 };
      c[i.noise ? 'noise' : i.critical ? 'critical' : 'warning']++;
      days.set(dayKey(d), c);
    }
  }
  return days;
}

function calendar(history, selected) {
  const today = startOfDay(Date.now());
  // 53 hafta, her sütun pazartesiyle başlar
  const first = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 364 - ((today.getDay() + 6) % 7));
  const counts = dayCounts(history, first);
  const weeks = [];
  for (let d = first; d <= today; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7)) weeks.push(d);
  const long = new Intl.DateTimeFormat(lang, { dateStyle: 'long' });
  const focusable = selected && parseDay(selected) >= first && parseDay(selected) <= today ? selected : dayKey(today);
  const cell = (week, row) => {
    const d = new Date(week.getFullYear(), week.getMonth(), week.getDate() + row);
    if (d > today) return h('td', {});
    const key = dayKey(d);
    const c = counts.get(key) ?? { critical: 0, warning: 0, noise: 0 };
    const n = c.critical + c.warning;
    const label = t().dayLabel(long.format(d), n, c.noise);
    return h(
      'td',
      {},
      h('a', {
        href: `#/day/${key}`,
        class: c.critical ? `c${Math.min(n, 3)}` : c.warning ? `w${Math.min(n, 3)}` : c.noise ? 'n' : undefined,
        title: label,
        'aria-label': label,
        'aria-current': key === selected ? 'date' : undefined,
        tabindex: key === focusable ? 0 : -1, // takvim tek sekme durağı, içinde ok tuşlarıyla gezilir
        'data-day': key,
        'data-key': `day-${key}`,
      }),
    );
  };
  // Ay adı ayın birini içeren haftanın üstüne yazılır, iki haftadan kısa kalan ayınki yazılmaz
  const starts = weeks.flatMap((w, n) => (n === 0 || new Date(w.getFullYear(), w.getMonth(), w.getDate() + 6).getDate() <= 7 ? [n] : []));
  const month = new Intl.DateTimeFormat(lang, { month: 'short' });
  const weekday = new Intl.DateTimeFormat(lang, { weekday: 'short' });
  const move = (e) => {
    const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[e.key];
    if (!step || !e.target.dataset.day) return;
    const d = parseDay(e.target.dataset.day);
    const target = e.currentTarget.querySelector(`[data-day="${dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + step))}"]`);
    if (!target) return;
    e.preventDefault();
    target.focus();
  };
  return h(
    'section',
    { class: 'list' },
    h('div', {}, h('h2', {}, t().calendarTitle), h('p', { class: 'hint' }, t().calendarHint)),
    h(
      'div',
      { class: 'scroll cal-box' },
      h(
        'table',
        { class: 'cal', onkeydown: move },
        h(
          'thead',
          { 'aria-hidden': 'true' },
          h(
            'tr',
            {},
            h('th', {}),
            starts.map((start, n) => {
              const span = (starts[n + 1] ?? weeks.length) - start;
              const w = weeks[start];
              return h('th', { colspan: span }, span >= 2 && h('span', {}, month.format(new Date(w.getFullYear(), w.getMonth(), w.getDate() + 6))));
            }),
          ),
        ),
        h(
          'tbody',
          {},
          [0, 1, 2, 3, 4, 5, 6].map((row) =>
            h(
              'tr',
              {},
              h('th', { 'aria-hidden': 'true' }, row % 2 === 0 && row < 6 && weekday.format(new Date(first.getFullYear(), first.getMonth(), first.getDate() + row))),
              weeks.map((w) => cell(w, row)),
            ),
          ),
        ),
      ),
    ),
    h(
      'p',
      { class: 'legend' },
      [[undefined, 'none'], ['w2', 'warning'], ['c2', 'critical'], ['n', 'noise']].map(([level, name]) => h('span', {}, h('i', { class: level }), t().legend[name])),
    ),
  );
}

let dayHidden = false; // "Listeyi gizle" bir güne tıklanana kadar geçerli

function dayView(key, list, above) {
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'full' }).format(parseDay(key));
  // Sayfanın başındaki açık sorunlar burada yinelenmez. Açık sonuçlar asıl nedenin kartında görünür.
  const shown = list.filter((i) => !above.has(i.id) && (i.closed_at || !list.some((x) => x.id === i.root_id)));
  const elsewhere = list.filter((i) => above.has(i.id) && !above.has(i.root_id)).length; // başlıktaki gibi, yalnız asıl nedenler
  const hide = (e) => {
    dayHidden = true;
    if (location.hash.startsWith('#/day/')) return; // bağlantı #/ adresine gider, yenileme oradan gelir
    e.preventDefault();
    refresh(true);
  };
  const groups = [
    [t().openList, shown.filter((i) => !i.closed_at)],
    [t().closedList, shown.filter((i) => i.closed_at && !i.noise)],
    [t().noiseList, shown.filter((i) => i.noise)],
  ];
  return h(
    'section',
    { class: 'list day', id: 'day' },
    h('div', { class: 'head' }, h('h2', {}, date), h('a', { href: '#/', onclick: hide }, t().hideDay)),
    elsewhere > 0 && h('p', { class: 'hint' }, t().shownAbove(elsewhere)),
    list.length
      ? groups.map(([title, items]) => items.length > 0 && h('section', { class: 'list' }, h('h3', {}, title), items.map((i) => incidentCard(i, list))))
      : h('p', { class: 'empty' }, t().dayEmpty),
  );
}

// --- Container'lar ---

function containersView(s) {
  const bad = (c) => s.incidents.some((i) => i.container === c.name && i.active && !i.closed_at);
  const modeChoice = (c) =>
    h(
      'span',
      { class: 'seg', role: 'radiogroup', 'aria-label': `${c.name}: ${t().col.mode}` },
      ['report', 'restart'].map((mode) =>
        h(
          'label',
          {},
          h('input', {
            type: 'radio',
            name: `mode-${c.name}`,
            'data-key': `mode-${c.name}-${mode}`,
            checked: c.mode === mode,
            onchange: () => act(`/api/containers/${encodeURIComponent(c.name)}/mode`, { mode }, t().modeSaved(c.name, mode)),
          }),
          t().mode[mode],
        ),
      ),
    );
  const stateOf = (c) => {
    const label = t().states[c.state] ?? c.state;
    if (bad(c)) return status('critical', `${label}, ${t().hasProblem}`);
    return status(c.state === 'running' ? 'good' : 'quiet', label);
  };
  return [
    h('div', { class: 'head' }, h('div', {}, h('h1', {}, t().containersTitle), h('p', {}, t().containersHint))),
    h(
      'div',
      { class: 'scroll stack' },
      h(
        'table',
        {},
        h('thead', {}, h('tr', {}, ['container', 'state', 'mode', 'inspected'].map((k) => h('th', { scope: 'col' }, t().col[k])))),
        h(
          'tbody',
          {},
          s.containers.toSorted((a, b) => bad(b) - bad(a)).map((c) =>
            h(
              'tr',
              {},
              h('th', { scope: 'row' }, c.name, h('span', { class: 'sub' }, c.image)),
              h('td', {}, stateOf(c), h('span', { class: 'sub' }, c.status)),
              h('td', {}, modeChoice(c)),
              h('td', {}, c.inspectedAt ? h('a', { href: `#/steps/${encodeURIComponent(c.name)}` }, when(c.inspectedAt)) : h('span', { class: 'hint' }, t().never)),
            ),
          ),
        ),
      ),
    ),
    s.notes.length > 0 &&
      h(
        'section',
        { class: 'list' },
        h('div', {}, h('h2', {}, t().notes), h('p', { class: 'hint' }, t().notesHint)),
        h(
          'div',
          { class: 'scroll' },
          h(
            'table',
            {},
            h(
              'tbody',
              {},
              s.notes.map((n) =>
                h(
                  'tr',
                  {},
                  h('th', { scope: 'row' }, n.container),
                  h('td', {}, n.title[lang], h('span', { class: 'sub mono' }, n.evidence[0])),
                  h('td', { class: 'num' }, h('button', { type: 'button', onclick: () => act(`/api/notes/${n.id}/delete`, {}, t().removed) }, t().remove)),
                ),
              ),
            ),
          ),
        ),
      ),
  ];
}

// --- Agent adımları ---

function toolOutput(raw) {
  try {
    const blocks = JSON.parse(raw);
    return Array.isArray(blocks) ? blocks.map((b) => b.text ?? '').join('\n') : raw;
  } catch {
    return raw; // uzun çıktı kesildiği için JSON bozuk olabilir
  }
}

function stepList(trace) {
  const isAnswer = (s) => s.tool === 'StructuredOutput';
  // Yarıda kalan incelemede "özet yeterliydi" denemez: kabul edilmiş yanıt olmalı. Eski kayıtlarda o adım yok.
  const enough = !trace.steps.some((s) => s.kind === 'tool' && !isAnswer(s)) && (!trace.prompt || trace.steps.some((s) => isAnswer(s) && s.output));
  return h(
    'ol',
    { class: 'steps' },
    trace.prompt && h('li', {}, h('details', {}, h('summary', {}, t().given), h('pre', {}, trace.prompt))),
    enough && h('li', {}, h('p', { class: 'hint' }, t().noTools)),
    trace.steps.map((s) => {
      if (s.kind === 'text') return h('li', {}, h('p', {}, s.text));
      const { container: _, ...input } = s.input ?? {};
      const args = isAnswer(s) ? '' : Object.entries(input).map(([k, v]) => `${k}=${JSON.stringify(v)}`).join('  ');
      const output = s.error ?? (isAnswer(s) ? JSON.stringify(s.input, null, 2) : s.output);
      return h(
        'li',
        { class: s.denied || s.error ? 'denied' : undefined },
        h('p', {}, h('strong', { class: 'mono' }, isAnswer(s) ? t().answer : s.tool), args && h('span', { class: 'mono hint' }, `  ${args}`)),
        s.denied && h('div', {}, status('critical', t().denied), h('pre', {}, s.denied)),
        output && h('details', {}, h('summary', {}, s.error ? t().error : t().output), h('pre', {}, toolOutput(output))),
      );
    }),
  );
}

const facts = (trace) =>
  h(
    'div',
    { class: 'facts' },
    h('span', {}, trace.model),
    h('span', {}, t().seconds(number(trace.ms / 1000, 1))),
    h('span', {}, t().tokens(number(trace.inputTokens), number(trace.outputTokens))),
    h('span', {}, t().cost(number(trace.costUsd, 4))),
  );

async function stepsView(name) {
  const runs = await api(`/api/containers/${encodeURIComponent(name)}/runs`);
  return [
    h('div', { class: 'head' }, h('div', {}, h('h1', {}, t().stepsTitle(name)), h('p', {}, t().stepsHint))),
    runs.length
      ? runs.map((r) =>
          h(
            'article',
            { class: 'run' },
            h('h2', {}, t().kind[r.kind] ?? r.kind, ', ', when(r.at)),
            r.trace && facts(r.trace),
            r.trace && stepList(r.trace),
            r.error && h('pre', {}, r.error),
          ),
        )
      : h('p', { class: 'empty' }, t().noRuns),
  ];
}

// --- Yönlendirme ---

let shown = '';

async function refresh(force = false) {
  const [page = '', arg] = location.hash.replace(/^#\/?/, '').split('/');
  const view = document.getElementById('view');
  try {
    if (!session) {
      session = await api('/api/session');
      chrome();
    }
    let nodes;
    let key;
    if (page === 'steps') {
      key = `${lang}${location.hash}`;
      if (!force && key === shown) return; // bu sayfa kendiliğinden değişmez
      nodes = await stepsView(decodeURIComponent(arg));
    } else {
      const s = await api('/api/state');
      // Kapanmış olaya gelen bağlantı, olayın son görüldüğü günü açar
      const linked = page === 'incident' && !s.incidents.some((i) => i.id === Number(arg)) && s.history.find((i) => i.id === Number(arg));
      const today = (!page || page === 'incident') && !dayHidden && dayKey(new Date()); // gün seçilmediyse bugün açık
      const shownDay = page === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(arg) ? arg : linked ? dayKey(new Date(linked.to)) : today;
      const day = shownDay && {
        key: shownDay,
        incidents: await api(`/api/incidents/between/${parseDay(shownDay).getTime()}/${nextDay(parseDay(shownDay)).getTime()}`),
      };
      key = `${lang}${page}${arg}${JSON.stringify(s)}${JSON.stringify(day)}${Math.floor(Date.now() / 60_000)}`;
      if (!force && key === shown) return;
      if (page === 'incident') opened.add(Number(arg)); // başka bir olaydan gelen bağlantı
      const alert = s.dockerError ? [t().dockerError, s.dockerError] : s.modelError && [t().modelError, s.modelError];
      nodes = [
        alert && h('div', { class: 'alert', role: 'alert' }, h('strong', {}, alert[0]), h('span', { class: 'sub' }, alert[1])),
        ...(page === 'containers' ? containersView(s) : findingsView(s, day)),
      ];
    }
    shown = key;
    // Yenileme klavye odağını kaybettirmesin
    const focused = document.activeElement?.dataset.key;
    const scrolled = view.querySelector('.cal-box')?.scrollLeft;
    view.replaceChildren(...nodes.flat(Infinity).filter(Boolean));
    // Dar ekranda takvim en yeni günden başlar
    const box = view.querySelector('.cal-box');
    if (box) box.scrollLeft = scrolled ?? box.scrollWidth;
    if (force && page === 'incident') view.querySelector(`[data-key="incident-${Number(arg)}"]`)?.scrollIntoView({ block: 'center' });
    if (focused) view.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  } catch (e) {
    if (e.status === 401) return showLogin();
    shown = '';
    view.replaceChildren(h('div', { class: 'alert', role: 'alert' }, h('strong', {}, t().offline), h('span', { class: 'sub' }, e.message)));
  }
}

function chrome() {
  document.documentElement.lang = lang;
  const page = location.hash.replace(/^#\/?/, '').split('/')[0];
  const links = { findings: '', containers: 'containers' };
  const nav = Object.entries(links).map(([key, path]) =>
    h('a', { href: `#/${path}`, 'aria-current': path === page || (key === 'findings' && (page === 'incident' || page === 'day')) ? 'page' : undefined }, t().nav[key]),
  );
  if (session?.password) nav.push(h('button', { type: 'button', onclick: () => act('/api/logout', {}, '') }, t().signOut));
  document.getElementById('nav').replaceChildren(...(session ? nav : []));
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
}

document.querySelector('.lang').addEventListener('click', (e) => {
  const next = e.target.dataset?.lang;
  if (!next) return;
  lang = next;
  localStorage.setItem('lang', lang);
  chrome();
  refresh(true);
});
addEventListener('hashchange', () => {
  if (location.hash.startsWith('#/day/')) dayHidden = false;
  chrome();
  refresh(true).then(() => {
    if (location.hash.startsWith('#/day/')) return; // odak tıklanan günde kalır, takvimde oklarla gezilmeye devam edilir
    if (!location.hash.startsWith('#/incident/')) scrollTo(0, 0);
    document.getElementById('view').focus({ preventScroll: true });
  });
});
chrome();
refresh(true);
setInterval(() => document.visibilityState === 'visible' && shown !== 'login' && refresh(), 4000);
