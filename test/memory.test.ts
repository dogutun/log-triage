import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { addNote, db, deleteNote, ensureIncident, notes, updateIncident } from '../src/db.ts';
import { recall, type Finding } from '../src/triage.ts';

const DAY = 24 * 60 * 60_000;
const T0 = Date.parse('2026-01-05T07:00:00Z');
const finding = (en: string): Finding => ({
  severity: 'warning',
  title: { tr: 'x', en },
  explanation: { tr: 'x', en: 'x' },
  suggestion: { tr: 'x', en: 'x' },
  evidence: [`kanıt: ${en}`],
  compose_suggestion: null,
});

test('hafıza: gürültü notu ve kapanmış olay ayrı listelenir, açık olay ve başka container girmez', () => {
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'log-triage-test-'));
  assert.equal(recall('web'), null, 'hafıza boşken prompta bir şey eklenmez');
  assert.equal(db().prepare('PRAGMA journal_mode').get()!.journal_mode, 'delete', 'WAL, Docker Desktop\'ta Windows diskinde çöküyor');

  const past = ensureIncident('web', T0);
  updateIncident(past.id, { findings: [finding('Out of memory')], restart_outcome: 'fixed', active: false, closed_at: T0 + DAY });
  const noisy = ensureIncident('web', T0 + 2 * DAY);
  updateIncident(noisy.id, { findings: [finding('Telemetry blocked')], active: false, closed_at: T0 + 2 * DAY });
  addNote('web', [finding('Telemetry blocked')], noisy.id);
  updateIncident(ensureIncident('web', T0 + 3 * DAY).id, { findings: [finding('Still open')] });
  addNote('api', [finding('Other container')]);

  const [dismissed, closed] = recall('web')!.split('Closed incidents:\n');
  assert.match(dismissed!, /^Dismissed findings:\n- .*: Telemetry blocked Evidence: \["kanıt: Telemetry blocked"\]\n$/);
  assert.equal(closed, '- 2026-01-05 to 2026-01-06: Out of memory A restart fixed it.');

  // Not silinirse kullanıcı yanılmıştır, olay gerçek sorun olarak geçmişe döner
  deleteNote(notes('web')[0]!.id);
  assert.doesNotMatch(recall('web')!, /Dismissed/);
  assert.match(recall('web')!, /Telemetry blocked/);
});
