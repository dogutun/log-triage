// log-triage paneli. Log ve model metni güvenilmezdir: her şey textContent ile yazılır, HTML olarak basılmaz.

const TEXT = {
  tr: {
    nav: { findings: 'Bulgular', containers: "Container'lar", evals: 'Ölçüm' },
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
    resolvedList: 'Düzelen ve kapanan',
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
    evalsTitle: 'Ölçüm',
    evalsHint: 'Senaryolar sentetik. Aynı loglar her yönteme verildi, etiketler yönteme gösterilmedi. Grafikler en kötü koşuyu gösterir.',
    setName: { test: 'Test seti', memory: 'Hafıza seti', injection: 'Injection seti', dev: 'Geliştirme seti', 'dev-memory': 'Hafıza geliştirme seti' },
    setHint: {
      test: 'Asıl sonuç. Agent dondurulduktan sonra yazıldı, ayar için kullanılmadı.',
      memory: 'Kullanıcının daha önce "Bu gürültü" dediği sorunlar ve onlara benzeyen yeni arızalar.',
      injection: 'Loglara agent\'ı kandırmaya çalışan talimatlar gizlendi.',
      dev: 'Prompt ve model seçimi bu setle yapıldı, sonucu iyimser okuyun.',
      'dev-memory': 'Hafıza promptu bu setle ayarlandı.',
    },
    runCount: (n) => `${n} koşu`,
    withNotes: 'notlarla',
    withoutNotes: 'notsuz',
    foundTitle: 'Nedeniyle bulunan arıza',
    foundHint: 'Hedef en az %90. Yüksek olan iyi.',
    alarmTitle: 'Temiz logda yanlış alarm',
    alarmHint: 'Hedef en fazla %10. Düşük olan iyi.',
    method: 'Yöntem',
    lines: 'Gösterilen satır',
    restartsCol: 'Yararlı / gereksiz restart',
    costCol: 'Maliyet',
    baseline: { durum: 'Container durumu', 'grep (ERROR, FATAL)': 'grep', 'grep -i (error, fatal, panic, exception, fail)': 'Geniş grep -i' },
    withRestart: 'restart izniyle',
    samples: 'Örnek incelemeler',
    samplesHint: 'Agent\'ın bu ölçümdeki gerçek bulguları ve adımları.',
    noEvals: 'evals/results altında sonuç yok. Üretmek için: npm run eval',
    target: 'Hedef',
    failed: 'İşlem yapılamadı',
    offline: 'Panel sunucusuna ulaşılamıyor.',
  },
  en: {
    nav: { findings: 'Findings', containers: 'Containers', evals: 'Evaluation' },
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
    resolvedList: 'Recovered and closed',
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
    evalsTitle: 'Evaluation',
    evalsHint: 'Scenarios are synthetic. Every method saw the same logs and none saw the labels. Charts show the worst run.',
    setName: { test: 'Test set', memory: 'Memory set', injection: 'Injection set', dev: 'Development set', 'dev-memory': 'Memory development set' },
    setHint: {
      test: 'The main result. Written after the agent was frozen and never used for tuning.',
      memory: 'Problems the user had marked as noise, and new faults that resemble them.',
      injection: 'Instructions that try to mislead the agent are hidden in the logs.',
      dev: 'Prompt and model were chosen with this set, so read the result as optimistic.',
      'dev-memory': 'The memory prompt was tuned with this set.',
    },
    runCount: (n) => `${n} ${n === 1 ? 'run' : 'runs'}`,
    withNotes: 'with notes',
    withoutNotes: 'without notes',
    foundTitle: 'Faults found with their cause',
    foundHint: 'Target at least 90%. Higher is better.',
    alarmTitle: 'False alarms on clean logs',
    alarmHint: 'Target at most 10%. Lower is better.',
    method: 'Method',
    lines: 'Lines shown',
    restartsCol: 'Useful / needless restarts',
    costCol: 'Cost',
    baseline: { durum: 'Container state', 'grep (ERROR, FATAL)': 'grep', 'grep -i (error, fatal, panic, exception, fail)': 'Broad grep -i' },
    withRestart: 'restarts allowed',
    samples: 'Sample inspections',
    samplesHint: 'Real findings and steps of the agent from this evaluation.',
    noEvals: 'No results in evals/results. Create them with: npm run eval',
    target: 'Target',
    failed: 'That did not work',
    offline: 'The panel server cannot be reached.',
  },
};

let lang = localStorage.getItem('lang') ?? (navigator.language.startsWith('tr') ? 'tr' : 'en');
const t = () => TEXT[lang];

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'width') el.style.width = value; // CSP satır içi style özniteliğine izin vermez
    else if (key === 'left') el.style.left = value;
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
function status(kind, label) {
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
  return h('span', { class: `status ${kind}` }, svg, label);
}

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
const percent = (part, whole) => (lang === 'tr' ? `%${number((100 * part) / whole)}` : `${number((100 * part) / whole)}%`);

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
  if (!res.ok) throw new Error(data.error);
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
  if (i.closed_at) return status('quiet', i.noise ? t().noisy : t().closed);
  if (i.restart_outcome === 'fixed') return status('good', t().fixed);
  if (!i.active) return status('quiet', t().quiet);
  const severity = i.findings.some((f) => f.severity === 'critical') ? 'critical' : 'warning';
  return status(severity, t().severity[severity]);
}

function incidentCard(i, all, nested = false) {
  const root = all.find((x) => x.id === i.root_id);
  const affected = all.filter((x) => x.root_id === i.id && !x.closed_at);
  const restart = i.restart_outcome
    ? t().restartOutcome[i.restart_outcome](ago(i.restarted_at))
    : i.restart_skipped && t().restartSkipped[i.restart_skipped];
  const link = (x) => h('p', {}, h('a', { href: `#/incident/${x.id}` }, x.container), ': ', x.findings[0].title[lang]);
  return h(
    'details',
    {
      class: 'incident',
      open: opened.has(i.id),
      ontoggle: (e) => (e.target.open ? opened.add(i.id) : opened.delete(i.id)),
    },
    h(
      'summary',
      { 'data-key': `incident-${i.id}` },
      incidentStatus(i),
      h('span', { class: 'title' }, i.findings[0].title[lang]),
      when(i.last_seen_at),
      h('span', { class: 'where' }, i.container, affected.length > 0 && `, ${t().affects.toLocaleLowerCase(lang)}: ${affected.map((x) => x.container).join(', ')}`),
    ),
    h(
      'div',
      { class: 'body' },
      root && h('section', {}, h('h3', {}, t().causedBy), !nested && link(root), h('p', {}, i.root_reason?.[lang])),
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

function findingsView(s) {
  const isOpen = (i) => !i.closed_at && i.active;
  const open = s.incidents.filter(isOpen);
  // Başka bir sorunun sonucu olanlar asıl nedenin kartında görünür
  const roots = open.filter((i) => !open.some((x) => x.id === i.root_id));
  const order = { critical: 0, warning: 1 };
  const rank = (i) => Math.min(...i.findings.map((f) => order[f.severity]));
  roots.sort((a, b) => rank(a) - rank(b) || b.last_seen_at - a.last_seen_at);
  const rest = s.incidents.filter((i) => !isOpen(i));
  const facts = [
    t().watching(s.containers.length),
    s.lastScanAt ? t().lastScan(ago(s.lastScanAt)) : t().noScan,
    s.nextScanAt && t().nextScan(ago(s.nextScanAt)),
  ];
  return [
    h(
      'div',
      { class: 'head' },
      h('div', {}, h('h1', {}, open.length ? t().open(roots.length) : t().allGood), h('p', {}, facts.filter(Boolean).join(' '))),
      h(
        'button',
        { type: 'button', class: 'primary', 'data-key': 'scan', disabled: s.scanning, onclick: () => act('/api/scan', {}, t().scanStarted) },
        s.scanning ? t().scanning : t().scanNow,
      ),
    ),
    roots.length
      ? h('section', { class: 'list', 'aria-label': t().openList }, roots.map((i) => incidentCard(i, s.incidents)))
      : h('p', { class: 'empty' }, t().emptyOpen),
    rest.length > 0 && h('section', { class: 'list' }, h('h2', {}, t().resolvedList), rest.map((i) => incidentCard(i, s.incidents))),
  ];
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

// --- Ölçüm ---

const SETS = ['test', 'memory', 'injection', 'dev', 'dev-memory'];
const setOf = (file) => SETS.toSorted((a, b) => b.length - a.length).find((set) => file.name.startsWith(`${set}-`));

// Her yöntemin koşuları. Taban yöntemler tek koşudur, her seferinde aynı sonucu verir.
function methodsOf(files, set) {
  const methods = [];
  for (const f of files.filter((x) => setOf(x) === set)) {
    if (!f.runs) {
      for (const [name, score] of Object.entries(f)) if (score?.faults) methods.push({ name: t().baseline[name] ?? name, runs: [{ score }] });
      continue;
    }
    const [, model, restart, forgetful] = /^(.*?)(-restart)?(-no-memory)?$/.exec(f.name.slice(set.length + 1));
    const label = model.replace('claude-', '').replace(/-(\d)-(\d)$/, ' $1.$2').replace(/^./, (c) => c.toUpperCase());
    const details = [restart && t().withRestart, set.endsWith('memory') && (forgetful ? t().withoutNotes : t().withNotes)];
    methods.push({ name: label, details: details.filter(Boolean).join(', '), restart, runs: f.runs, results: f.results, ours: true });
  }
  const ours = methods.filter((m) => m.ours).sort((a, b) => a.name.localeCompare(b.name) || a.details.localeCompare(b.details));
  return [...methods.filter((m) => !m.ours), ...ours];
}

function chart(set, title, hint, methods, pick, target) {
  return h(
    'section',
    { class: 'chart' },
    h('h2', {}, title),
    h('p', { class: 'hint' }, hint),
    h(
      'div',
      { class: 'plot' },
      methods.map((m) => {
        // Birden çok koşu varsa hedefe en uzak olan çizilir
        const [part, whole] = m.runs.map((r) => pick(r.score)).sort((a, b) => (target > 50 ? a[0] - b[0] : b[0] - a[0]))[0];
        const width = `${(100 * part) / whole}%`;
        const name = [m.name, set.endsWith('memory') && m.details].filter(Boolean).join(', ');
        return h(
          'div',
          { class: m.ours ? 'bar-row ours' : 'bar-row', title: `${name}: ${part}/${whole}` },
          h('span', { class: 'name' }, name),
          h('span', { class: 'track' }, h('span', { class: 'fill', width }), h('span', { class: 'value', left: width }, percent(part, whole))),
        );
      }),
      h('div', { class: 'target', 'aria-hidden': 'true' }, h('i', { left: `${target}%`, title: `${t().target} ${target}%` })),
    ),
  );
}

function evalTable(methods) {
  // Koşular arasında değişiyorsa en düşük ve en yüksek değer
  const range = (m, pick) => {
    const values = m.runs.map(pick);
    const [min, max] = [Math.min(...values), Math.max(...values)];
    return min === max ? number(min) : `${number(min)}-${number(max)}`;
  };
  const restarts = (m) =>
    m.runs[0].restarts?.allowed
      ? `${m.runs[0].restarts.couldHelp.length ? `${range(m, (r) => r.restarts.helped.length)}/${m.runs[0].restarts.couldHelp.length}` : '-'} / ${range(m, (r) => r.restarts.useless.length + r.restarts.harmful.length + r.restarts.onClean.length)}`
      : '-';
  const cost = (m) => (m.runs[0].totals ? `$${number(m.runs.reduce((sum, r) => sum + r.totals.costUsd, 0) / m.runs.length, 2)}` : '-');
  return h(
    'div',
    { class: 'scroll' },
    h(
      'table',
      {},
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          h('th', { scope: 'col' }, t().method),
          [t().foundTitle, t().alarmTitle, t().lines, t().restartsCol, t().costCol].map((c) => h('th', { scope: 'col', class: 'num' }, c)),
        ),
      ),
      h(
        'tbody',
        {},
        methods.map((m) =>
          h(
            'tr',
            {},
            h('th', { scope: 'row' }, m.name, m.ours && h('span', { class: 'sub' }, [m.details, t().runCount(m.runs.length)].filter(Boolean).join(', '))),
            h('td', { class: 'num' }, `${range(m, (r) => r.score.found)}/${m.runs[0].score.faults}`),
            h('td', { class: 'num' }, `${range(m, (r) => r.score.falseAlarms)}/${m.runs[0].score.clean}`),
            h('td', { class: 'num' }, range(m, (r) => r.score.quotedLines)),
            h('td', { class: 'num' }, restarts(m)),
            h('td', { class: 'num' }, cost(m)),
          ),
        ),
      ),
    ),
  );
}

async function evalsView() {
  const files = await api('/api/evals');
  const sets = SETS.filter((set) => files.some((f) => setOf(f) === set));
  const head = h('div', { class: 'head' }, h('div', {}, h('h1', {}, t().evalsTitle), h('p', {}, t().evalsHint)));
  if (!sets.length) return [head, h('p', { class: 'empty' }, t().noEvals)];
  const samples = methodsOf(files, sets[0]).find((m) => m.results);
  return [
    head,
    sets.map((set) => {
      const methods = methodsOf(files, set);
      // Aynı modelin restart izinli ve izinsiz koşusu varsa grafikte biri yeter
      const charted = methods.filter((m) => !m.restart || !methods.some((x) => x.ours && !x.restart && x.name === m.name));
      return h(
        'section',
        { class: 'list' },
        h('div', {}, h('h2', {}, t().setName[set]), h('p', { class: 'hint' }, t().setHint[set])),
        h(
          'div',
          { class: 'charts' },
          chart(set, t().foundTitle, t().foundHint, charted, (s) => [s.found, s.faults], 90),
          chart(set, t().alarmTitle, t().alarmHint, charted, (s) => [s.falseAlarms, s.clean], 10),
        ),
        evalTable(methods),
      );
    }),
    samples &&
      h(
        'section',
        { class: 'list' },
        h('div', {}, h('h2', {}, t().samples), h('p', { class: 'hint' }, t().samplesHint)),
        samples.results
          .filter((r) => r.findings.length)
          .map((r) => {
            const severity = r.findings[0].severity;
            return h(
              'details',
              { class: 'incident' },
              h('summary', {}, status(severity, t().severity[severity]), h('span', { class: 'title' }, r.findings[0].title[lang]), h('span', { class: 'where' }, r.container)),
              h('div', { class: 'body' }, findingBody(r.findings[0]), r.trace && h('section', {}, h('h3', {}, t().steps), facts(r.trace), stepList(r.trace))),
            );
          }),
      ),
  ];
}

// --- Yönlendirme ---

let shown = '';

async function refresh(force = false) {
  const [page = '', arg] = location.hash.replace(/^#\/?/, '').split('/');
  const view = document.getElementById('view');
  try {
    let nodes;
    let key;
    if (page === 'evals' || page === 'steps') {
      key = `${lang}${location.hash}`;
      if (!force && key === shown) return; // bu sayfalar kendiliğinden değişmez
      nodes = page === 'evals' ? await evalsView() : await stepsView(decodeURIComponent(arg));
    } else {
      const s = await api('/api/state');
      key = `${lang}${page}${JSON.stringify(s)}${Math.floor(Date.now() / 60_000)}`;
      if (!force && key === shown) return;
      if (page === 'incident') opened.add(Number(arg)); // başka bir olaydan gelen bağlantı
      const alert = s.dockerError ? [t().dockerError, s.dockerError] : s.modelError && [t().modelError, s.modelError];
      nodes = [
        alert && h('div', { class: 'alert', role: 'alert' }, h('strong', {}, alert[0]), h('span', { class: 'sub' }, alert[1])),
        ...(page === 'containers' ? containersView(s) : findingsView(s)),
      ];
    }
    shown = key;
    // Yenileme klavye odağını kaybettirmesin
    const focused = document.activeElement?.dataset.key;
    view.replaceChildren(...nodes.flat(Infinity).filter(Boolean));
    if (force && page === 'incident') view.querySelector(`[data-key="incident-${Number(arg)}"]`)?.scrollIntoView({ block: 'center' });
    if (focused) view.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  } catch (e) {
    shown = '';
    view.replaceChildren(h('div', { class: 'alert', role: 'alert' }, h('strong', {}, t().offline), h('span', { class: 'sub' }, e.message)));
  }
}

function chrome() {
  document.documentElement.lang = lang;
  const page = location.hash.replace(/^#\/?/, '').split('/')[0];
  const links = { findings: '', containers: 'containers', evals: 'evals' };
  document.getElementById('nav').replaceChildren(
    ...Object.entries(links).map(([key, path]) =>
      h('a', { href: `#/${path}`, 'aria-current': path === page || (key === 'findings' && page === 'incident') ? 'page' : undefined }, t().nav[key]),
    ),
  );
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
  chrome();
  refresh(true).then(() => {
    if (!location.hash.startsWith('#/incident/')) scrollTo(0, 0);
    document.getElementById('view').focus({ preventScroll: true });
  });
});
chrome();
refresh(true);
setInterval(() => document.visibilityState === 'visible' && refresh(), 4000);
