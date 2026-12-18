import { setTimeout as sleep } from 'node:timers/promises';
import { setContainer } from './db.ts';
import { listContainers, listenStops } from './docker.ts';
import { check, nextAt, progress, scan } from './watch.ts';
import { startWeb } from './web.ts';

const MODEL = process.env.TRIAGE_MODEL || 'claude-haiku-5-5';
const SCAN_AT = process.env.SCAN_AT || '07:00';
const CHECK_MINUTES = Number(process.env.CHECK_MINUTES || 2);
if (!(CHECK_MINUTES > 0)) throw new Error('CHECK_MINUTES sıfırdan büyük bir sayı olmalı');

const PORT = Number(process.env.PANEL_PORT || 8090);
const HOST = process.env.PANEL_HOST || '127.0.0.1';
const PASSWORD = process.env.PANEL_PASSWORD ?? '';
// Container içinde program her adresi dinler. Dışarıya hangi adresten açıldığını PANEL_BIND söyler.
const exposed = !['127.0.0.1', 'localhost', '::1'].includes(process.env.PANEL_BIND || HOST);
if (exposed && !PASSWORD) {
  console.error('Panel ağa açılıyor ama parolası yok. PANEL_PASSWORD verin ya da portu yalnız 127.0.0.1 adresine açıp PANEL_BIND=127.0.0.1 yazın.');
  process.exit(1);
}
await startWeb({
  model: MODEL,
  host: HOST,
  port: PORT,
  password: PASSWORD,
  hosts: (process.env.PANEL_HOSTS ?? '').split(',').map((h) => h.trim()).filter(Boolean),
});
console.log(`Panel: http://localhost:${PORT}`);

// Bir turdaki hata (Docker'a ulaşılamaması gibi) döngüyü durdurmaz
async function forever(name: string, turn: () => Promise<void>, pauseMs: number): Promise<never> {
  for (;;) {
    try {
      await turn();
    } catch (e) {
      console.error(`${name}: ${e}`);
    }
    await sleep(pauseMs);
  }
}

process.once('SIGTERM', () => process.exit()); // container hemen dursun

// docker-proxy biraz sonra açılabilir. Beklenmezse ilk kontrol CHECK_MINUTES kadar gecikir.
for (let i = 0; i < 30; i++) {
  if (await listContainers().then(() => true, () => false)) break;
  await sleep(1_000);
}

let lastStop = new Date(0); // log-triage kapalıyken yapılan durdurmalar, Docker'ın hâlâ sakladığı kadarı
void forever(
  'Event akışı',
  () =>
    listenStops(lastStop, (name, at) => {
      setContainer(name, { stopped_at: at });
      lastStop = new Date(at);
    }),
  5_000,
);

await sleep(1_000); // önce bekleyen durdurma event'leri işlensin, yoksa arıza sanılırlar
void forever('Durum kontrolü', async () => void (await check(MODEL)), CHECK_MINUTES * 60_000);

void forever(
  'Günlük tarama',
  async () => {
    const at = nextAt(SCAN_AT);
    progress.nextScanAt = at.getTime();
    console.log(`Sonraki tarama: ${at.toLocaleString('tr-TR')}`);
    await sleep(at.getTime() - Date.now());
    await scan(MODEL);
  },
  1_000,
);
