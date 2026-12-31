/* node test.js — the rules, the shelf, and every case file. No DOM. */
var fs = require('fs');
var path = require('path');
var L = require('./logic.js');

var pass = 0, fail = 0, failures = [];
function ok(name, cond, extra) {
  if (cond) { pass++; return; }
  fail++;
  failures.push(name + (extra ? ' — ' + extra : ''));
}
function eq(name, a, b) { ok(name, a === b, 'got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)); }

var MANIFEST = JSON.parse(fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf8'));
var cases = {};
MANIFEST.cases.forEach(function (m) {
  cases[m.id] = JSON.parse(fs.readFileSync(path.join(__dirname, 'cases', m.file), 'utf8'));
});
var A = cases.nia, B = cases.fair;              // the two shipped cases
var qa = A.guide.questions, qb = B.guide.questions;
var q1 = qa[0], q2 = qa[1], q3 = qa[2];

/* ---------- 1. normalising and matching ---------- */
eq('norm strips case', L.norm('She GOT Cut!'), 'she got cut');
eq('norm strips apostrophes', L.norm("didn't make it"), 'didnt make it');
eq('norm collapses space', L.norm('  a   b  '), 'a b');

ok('single substring accept', L.matchAnswer(q1, 'she got cut from the team').result === 'accept');
ok('group accept needs both terms', L.matchAnswer(q1, 'the roster says she was cut').result === 'accept');
ok('group accept fails on half', L.matchAnswer(q1, 'the roster looks fine').result === 'partial');
ok('partial reply carries text', /Right place/.test(L.matchAnswer(q1, 'it was about the team').text));
ok('default reject', L.matchAnswer(q1, 'maybe it was aliens').result === 'reject');
ok('one word is not an answer', L.matchAnswer(q1, 'cut').result === 'short');
ok('empty answer is short', L.matchAnswer(q1, '   ').result === 'short');
eq('matching is deterministic', L.matchAnswer(q2, 'she was embarrassed').result, L.matchAnswer(q2, 'SHE WAS EMBARRASSED!!').result);

/* ---------- 2. a named reject beats a right-sounding phrase ---------- */
ok('q3 refuses "nothing"', L.matchAnswer(q3, 'i say nothing at all').result === 'reject');
ok('q3 refuses "leave her alone"', L.matchAnswer(q3, 'i should leave her alone').result === 'reject');
ok('q2 refuses guilt', /deleted a message, not a friendship/.test(L.matchAnswer(q2, 'she hates me').text));
ok('a contradiction still loses', L.matchAnswer(q3, "i'd tell her nothing at all").result === 'reject');
ok('and so does pushing it to Dev', L.matchAnswer(q3, "i'd ask dev to sort it out").result === 'reject');
ok('a real offer still wins', L.matchAnswer(q3, "i'd text her that i'm here").result === 'accept');

/* ---------- 3. the second case obeys the same rules ---------- */
ok('B q1 accepts the mug', L.matchAnswer(qb[0], 'it was under the mug the whole time').result === 'accept');
ok('B q1 refuses blaming Maya', L.matchAnswer(qb[0], 'maybe maya took it').result === 'reject');
ok('B q1 refuses blaming Rick', L.matchAnswer(qb[0], 'rick did it').result === 'reject');
ok('B q3 refuses a private fix', L.matchAnswer(qb[2], 'just to maya in a dm').result === 'reject');
ok('B q3 accepts the photo', L.matchAnswer(qb[2], "here's the photo, nobody took it").result === 'accept');

/* ---------- 4. the hint ladder and the ask-timing gate ---------- */
ok('no hints before a stall', L.isStalled({ question: q1, elapsedSecs: 300, opens: {} }) === false);
ok('stuck by opening one thing 3x', L.isStalled({ question: q1, elapsedSecs: 120, opens: { ph3: 3 } }) === true);
ok('stuck by 2 rejects', L.isStalled({ question: q1, elapsedSecs: 120, opens: {}, rejectsByQ: { q1: 2 } }) === true);
ok('never in the first minute', L.isStalled({ question: q1, elapsedSecs: 30, opens: { ph3: 9 }, rejectsByQ: { q1: 9 } }) === false);
ok('1 open is not a stall', L.isStalled({ question: q1, elapsedSecs: 120, opens: { ph3: 1 } }) === false);

eq('first rung is hint 1', L.nextHint(q1, []).index, 0);
eq('rung 3 needs 1 and 2 opened', L.nextHint(q1, ['q1:0']).index, 1);
eq('rung 3 opens after 1 and 2', L.nextHint(q1, ['q1:0', 'q1:1']).index, 2);
eq('no fourth rung', L.nextHint(q1, ['q1:0', 'q1:1', 'q1:2']), null);
eq('hintsShown counts a gap as zero', L.hintsShown(q1, ['q1:1']), 0);

/* ---------- 5. the shelf ---------- */
var vm = L.validateManifest(MANIFEST);
ok('cases.json validates', vm.ok, vm.errors.join(' | '));
ok('the shelf carries both cases', MANIFEST.cases.length === 2, 'got ' + MANIFEST.cases.length);
MANIFEST.cases.forEach(function (m) {
  ok('case file exists: ' + m.file, fs.existsSync(path.join(__dirname, 'cases', m.file)));
});

/* ---------- 6. every case: valid, solvable, shippable, assets on disk ---------- */
MANIFEST.cases.forEach(function (m) {
  var c = cases[m.id];
  var v = L.validateCase(c);
  ok(m.id + ': case validates', v.ok, v.errors.join(' | '));
  eq(m.id + ': three questions', c.guide.questions.length, 3);

  // the phrasings the case itself ships — the brief's rule, enforced per case
  c.guide.questions.forEach(function (q) {
    (c.tests[q.id].accept || []).forEach(function (p) {
      eq(m.id + '/' + q.id + ' accepts "' + p + '"', L.matchAnswer(q, p).result, 'accept');
    });
    (c.tests[q.id].reject || []).forEach(function (p) {
      ok(m.id + '/' + q.id + ' refuses "' + p + '"', L.matchAnswer(q, p).result !== 'accept',
        'result was ' + L.matchAnswer(q, p).result);
    });
    ok(m.id + '/' + q.id + ': a dead answer still gets a real reply',
      L.matchAnswer(q, 'zzz nothing matches zzz').text.length > 30);
  });

  // assets: a referenced photo must exist and carry alt text; a voice note must ship its audio
  var photos = 0, voices = 0;
  c.phone.apps.forEach(function (a) {
    (a.albums || []).forEach(function (alb) {
      alb.items.forEach(function (it) {
        if (!it.src) return;
        photos++;
        ok(m.id + ': photo exists ' + it.src, fs.existsSync(path.join(__dirname, it.src)));
        ok(m.id + ': photo has alt ' + it.id, !!it.alt);
      });
    });
    (a.threads || []).forEach(function (th) {
      th.messages.forEach(function (msg) {
        if (!msg.voice || !msg.voice.src) return;
        voices++;
        ok(m.id + ': voice exists ' + msg.voice.src, fs.existsSync(path.join(__dirname, msg.voice.src)));
        ok(m.id + ': voice keeps its transcript', !!msg.voice.transcript);
      });
    });
  });
  ok(m.id + ': at least one real photo', photos >= 1, 'found ' + photos);

  // the lock has to be openable from something that is actually on the phone
  var locks = c.phone.apps.filter(function (a) { return a.type === 'locked'; });
  ok(m.id + ': has a locked app', locks.length >= 1);
  locks.forEach(function (a) {
    ok(m.id + ': ' + a.id + ' clue resolves', !!L.clueItem(c, a.clue), 'clue ' + a.clue);
    eq(m.id + ': ' + a.id + ' code is stated in its clue', L.clueText(c, a.clue).indexOf(String(a.code)) !== -1, true);
  });

  // the ending has somewhere to land
  var threads = [];
  c.phone.apps.forEach(function (a) { (a.threads || []).forEach(function (t) { threads.push(t.id); }); });
  ok(m.id + ': epilogue thread exists (' + c.epilogue.thread + ')', threads.indexOf(c.epilogue.thread) !== -1,
    'threads: ' + threads.join(', '));
  ok(m.id + ': epilogue closing is written', (c.epilogue.closing || '').length > 20);
});

/* ---------- 7. the assets stay light enough for school wifi ---------- */
var assetBytes = 0;
var assetList = fs.readdirSync(path.join(__dirname, 'assets'));
assetList.forEach(function (f) {
  var size = fs.statSync(path.join(__dirname, 'assets', f)).size;
  assetBytes += size;
  ok('asset under 200 KB: ' + f, size <= 200 * 1024, Math.round(size / 1024) + ' KB');
});
ok('every asset is referenced by a case',
  assetList.every(function (f) {
    return JSON.stringify(cases).indexOf('assets/' + f) !== -1;
  }), assetList.join(', '));
ok('total asset weight under 400 KB', assetBytes <= 400 * 1024,
  Math.round(assetBytes / 1024) + ' KB across ' + assetList.length + ' files');

/* ---------- 8. the wording stays American, and currency stays dollars ---------- */
MANIFEST.cases.forEach(function (m) {
  var raw = fs.readFileSync(path.join(__dirname, 'cases', m.file), 'utf8');
  ['£', 'fete', 'Fete', 'Year 6', 'noticeboard', 'practise', 'Mum', 'queue'].forEach(function (bad) {
    ok(m.id + ': no "' + bad + '" in the case text', raw.indexOf(bad) === -1);
  });
});

/* ---------- 9. a broken case is caught, not shipped ---------- */
var broken = JSON.parse(JSON.stringify(A));
broken.guide.questions[0].accept = [];
ok('empty accept list is caught', L.validateCase(broken).ok === false);
var broken2 = JSON.parse(JSON.stringify(A));
broken2.phone.apps.filter(function (a) { return a.type === 'locked'; })[0].clue = 'notes/nope';
ok('dangling code clue is caught', L.validateCase(broken2).ok === false);
var broken3 = JSON.parse(JSON.stringify(A));
broken3.guide.questions[1].hints = ['only one'];
ok('short hint ladder is caught', L.validateCase(broken3).ok === false);
var broken4 = JSON.parse(JSON.stringify(B));
broken4.tests.q2.accept = ['too few'];
ok('a thin phrasing battery is caught', L.validateCase(broken4).ok === false);
var broken5 = JSON.parse(JSON.stringify(B));
delete broken5.epilogue.thread;
ok('an epilogue with no thread named is caught', L.validateCase(broken5).ok === false);
var broken6 = JSON.parse(JSON.stringify(A));
delete broken6.guide.questions[2].short;
ok('a question with no recap label is caught', L.validateCase(broken6).ok === false);

console.log(fail ? 'FAILURES:\n  ' + failures.join('\n  ') : '');
console.log((pass) + '/' + (pass + fail) + ' tests passed');
process.exit(fail ? 1 : 0);
