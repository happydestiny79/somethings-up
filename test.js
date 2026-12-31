/* node test.js — rules + the real case file. No DOM. */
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

var CASE = JSON.parse(fs.readFileSync(path.join(__dirname, 'case.json'), 'utf8'));
var Q = CASE.guide.questions;
var q1 = Q[0], q2 = Q[1], q3 = Q[2];

/* 1. normalising */
eq('norm strips case', L.norm('She GOT Cut!'), 'she got cut');
eq('norm strips apostrophes', L.norm("didn't make it"), 'didnt make it');
eq('norm collapses space', L.norm('  a   b  '), 'a b');

/* 2. matching */
ok('single substring accept', L.matchAnswer(q1, 'she got cut from the team').result === 'accept');
ok('group accept needs both terms', L.matchAnswer(q1, 'the roster says she was cut').result === 'accept');
ok('group accept fails on half', L.matchAnswer(q1, 'the roster looks fine').result === 'partial');
ok('partial reply carries text', /Right place/.test(L.matchAnswer(q1, 'it was about the team').text));
ok('named reject beats generic', /Photos/.test(L.matchAnswer(q1, 'nothing happened').text));
ok('default reject', L.matchAnswer(q1, 'maybe it was aliens').result === 'reject');
ok('one word is not an answer', L.matchAnswer(q1, 'cut').result === 'short');
ok('empty answer is short', L.matchAnswer(q1, '   ').result === 'short');

/* 3. a real player, in their own words, is accepted on every question */
var walk = [
  [q1, 'she got cut from the track team'],
  [q1, 'she was cut from the roster'],
  [q1, "she didn't make the team"],
  [q2, 'she was embarrassed'],
  [q2, "she didn't want me to know"],
  [q2, "it was hard to say out loud"],
  [q3, 'i saw the roster and that sucks'],
  [q3, 'hey are you ok, i\'m here'],
  [q3, 'want to talk about it whenever you want']
];
walk.forEach(function (w, i) {
  eq('walkthrough ' + (i + 1) + ' accepted', L.matchAnswer(w[0], w[1]).result, 'accept');
});

/* 4. the bad answers are named, not generic */
ok('q3 refuses "nothing"', /whole week of nothing/.test(L.matchAnswer(q3, 'i say nothing at all').text));
ok('q3 refuses "leave her alone"', /Space is not wrong/.test(L.matchAnswer(q3, 'i should leave her alone').text));
ok('q2 refuses guilt', /deleted a message, not a friendship/.test(L.matchAnswer(q2, 'she hates me').text));
ok('a contradiction still loses', L.matchAnswer(q3, "i'd tell her nothing at all").result === 'reject');
ok('and so does pushing it to Dev', L.matchAnswer(q3, "i'd ask dev to sort it out").result === 'reject');
ok('a real offer still wins', L.matchAnswer(q3, "i'd text her that i'm here").result === 'accept');

/* 5. hint ladder */
ok('no hints before a stall', L.isStalled({ question: q1, elapsedSecs: 300, opens: {}, rejectsByStage: {} }) === false);
ok('stuck by opening one thing 3x', L.isStalled({ question: q1, elapsedSecs: 120, opens: { ph3: 3 } }) === true);
ok('stuck by 2 rejects', L.isStalled({ question: q1, elapsedSecs: 120, opens: {}, rejectsByQ: { q1: 2 } }) === true);
ok('never in the first minute', L.isStalled({ question: q1, elapsedSecs: 30, opens: { ph3: 9 }, rejectsByQ: { q1: 9 } }) === false);
ok('1 open is not a stall', L.isStalled({ question: q1, elapsedSecs: 120, opens: { ph3: 1 } }) === false);

eq('first rung is hint 1', L.nextHint(q1, []).index, 0);
eq('rung 3 needs 1 and 2 opened', L.nextHint(q1, ['q1:0']).index, 1);
eq('rung 3 opens after 1 and 2', L.nextHint(q1, ['q1:0', 'q1:1']).index, 2);
eq('no fourth rung', L.nextHint(q1, ['q1:0', 'q1:1', 'q1:2']), null);
eq('hintsShown counts a gap as zero', L.hintsShown(q1, ['q1:1']), 0);

/* 6. the case file itself is solvable and renderable */
var v = L.validateCase(CASE);
ok('case.json validates', v.ok, v.errors.join(' | '));
eq('case has 3 questions', CASE.guide.questions.length, 3);

/* 7. the lock is discoverable from a clue that is actually on the phone */
var journal = CASE.phone.apps.filter(function (a) { return a.type === 'locked'; })[0];
ok('locked app exists', !!journal);
eq('journal code is stated in its clue', L.clueText(CASE, journal.clue).indexOf(journal.code) !== -1, true);
eq('journal clue resolves', !!L.clueItem(CASE, journal.clue), true);

/* 8. every photo the case points at exists on disk, with alt text */
var photoCount = 0;
CASE.phone.apps.filter(function (a) { return a.type === 'photos'; }).forEach(function (a) {
  a.albums.forEach(function (alb) {
    alb.items.forEach(function (it) {
      if (!it.src) return;
      photoCount++;
      ok('photo file exists: ' + it.src, fs.existsSync(path.join(__dirname, it.src)));
      ok('photo has alt text: ' + it.id, !!it.alt);
    });
  });
});
ok('at least two real photos are wired', photoCount >= 2, 'found ' + photoCount);

/* 8b. a voice note that claims audio must ship the audio */
var voiceCount = 0;
CASE.phone.apps.filter(function (a) { return a.type === 'messages'; }).forEach(function (a) {
  a.threads.forEach(function (th) {
    th.messages.forEach(function (m) {
      if (!m.voice || !m.voice.src) return;
      voiceCount++;
      ok('voice file exists: ' + m.voice.src, fs.existsSync(path.join(__dirname, m.voice.src)));
      ok('voice note keeps its transcript', !!m.voice.transcript);
    });
  });
});
ok('the Nia voice note is real audio', voiceCount >= 1, 'found ' + voiceCount);

/* 9. a broken case is caught, not shipped */
var broken = JSON.parse(JSON.stringify(CASE));
broken.guide.questions[0].accept = [];
ok('empty accept list is caught', L.validateCase(broken).ok === false);
var broken2 = JSON.parse(JSON.stringify(CASE));
broken2.phone.apps.filter(function (a) { return a.type === 'locked'; })[0].clue = 'notes/nope';
ok('dangling code clue is caught', L.validateCase(broken2).ok === false);
var broken3 = JSON.parse(JSON.stringify(CASE));
broken3.guide.questions[1].hints = ['only one'];
ok('short hint ladder is caught', L.validateCase(broken3).ok === false);

/* 10. determinism: same input, same verdict */
eq('matching is deterministic', L.matchAnswer(q2, 'she was embarrassed').result, L.matchAnswer(q2, 'SHE WAS EMBARRASSED!!').result);


/* 11. a battery of plausible answers, in kid words — the brief's rule: a single exact
   string is how a right idea gets marked wrong. Every one of these must be accepted. */
var BATTERY = [
  [q1, 'she got cut from the team'],
  [q1, "she didn't make the roster"],
  [q1, "she's not on the team anymore"],
  [q1, 'coach cut her'],
  [q1, 'she was off the team'],
  [q1, 'she lost her spot'],
  [q1, 'she got kicked off'],
  [q1, "she isn't on the list"],
  [q1, 'track cut her'],
  [q1, "she didn't get picked"],
  [q1, 'she was removed from the roster'],
  [q2, 'she was embarrassed'],
  [q2, 'she felt ashamed'],
  [q2, "she didn't want anyone to know"],
  [q2, "she didn't want us to know"],
  [q2, 'it was humiliating'],
  [q2, "she couldn't say it"],
  [q2, 'it was too hard to say'],
  [q2, 'she was scared to say it'],
  [q2, 'it would have hurt to say'],
  [q2, 'she was too proud'],
  [q2, "she thought we'd laugh"],
  [q3, 'i saw the roster, that sucks'],
  [q3, 'are you ok'],
  [q3, 'how are you doing'],
  [q3, "i'm here if you want to talk"],
  [q3, "you don't have to talk about it"],
  [q3, 'want to come over and hang out'],
  [q3, "i noticed you've been quiet"],
  [q3, "i'm sorry that happened"],
  [q3, 'what can i do'],
  [q3, 'do you want to talk about it'],
  [q3, "i'm not going anywhere"],
  [q3, "that's really unfair"]
];
var misses = [];
BATTERY.forEach(function (row) {
  var got = L.matchAnswer(row[0], row[1]).result;
  if (got !== 'accept') misses.push(row[0].id + ': "' + row[1] + '" -> ' + got);
});
ok('battery of ' + BATTERY.length + ' kid phrasings all read as right', misses.length === 0, misses.join(' | '));

/* 12. every reject still sends the player somewhere */
Q.forEach(function (q) {
  var r = L.matchAnswer(q, 'zzz nothing matches this zzz');
  ok(q.id + ': a dead answer still gets a real reply', r.text.length > 30);
});

console.log(fail ? 'FAILURES:\n  ' + failures.join('\n  ') : '');
console.log((pass) + '/' + (pass + fail) + ' tests passed');
process.exit(fail ? 1 : 0);
