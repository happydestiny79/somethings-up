#!/usr/bin/env node
/* qa/fairness.js — how often does the parser refuse a right answer?

The bet in this game is that a kid typing the right idea in their own words is accepted.
That bet has a falsifier: our own matcher refusing a right answer. This measures it.

  node qa/fairness.js            summary, exits 1 only on a gated failure
  node qa/fairness.js --all      also list every mutation that was refused

Gated (must be 100%): changes no human would call a different answer — case, punctuation,
extra spaces, an "i think"/"maybe" wrapper, a missing apostrophe.
Reported, never gated: typos and truncations (a nudge is a fine reply to those) and
cross-question collisions (typing question 1's answer into question 3).
*/
var fs = require('fs');
var path = require('path');
var L = require('../logic.js');

var LIST_ALL = process.argv.indexOf('--all') !== -1;
var ROOT = path.join(__dirname, '..');
var shelf = JSON.parse(fs.readFileSync(path.join(ROOT, 'cases.json'), 'utf8'));

function strip(s) { return String(s).replace(/[^\x20-\x7E]/g, '').trim(); }

// Mutations that a person would call "the same answer".
var SAME = [
  ['as typed', function (s) { return s; }],
  ['capitals', function (s) { return s.toUpperCase(); }],
  ['two spaces', function (s) { return s.replace(/ /g, '  '); }],
  ['padded', function (s) { return '  ' + s + '   '; }],
  ['no apostrophes', function (s) { return s.replace(/'/g, ''); }],
  ['with a period', function (s) { return s.replace(/[.!?]*$/, '') + '.'; }],
  ['i think ...', function (s) { return 'i think ' + s; }],
  ['maybe ...', function (s) { return 'maybe ' + s; }],
  ['... i guess', function (s) { return s + ', i guess'; }]
];

// Mutations a person would call "close enough to be worth a nudge".
var NEAR = [
  ['first 3 words', function (s) { return s.split(' ').slice(0, 3).join(' '); }],
  ['drop a letter', function (s) { var w = s.split(' ').filter(function (x) { return x.length > 4; })[0];
    return w ? s.replace(w, w.slice(0, w.length - 1)) : s; }],
  ['swap two letters', function (s) { var w = s.split(' ').filter(function (x) { return x.length > 3; })[0];
    if (!w) return s; return s.replace(w, w.slice(0, 2) + w[2] + w[1] + w.slice(3)); }]
];

var gated = [], near = [], falseAccepts = [], bleed = [];
var sameTries = 0, nearTries = 0;

shelf.cases.forEach(function (entry) {
  var c = JSON.parse(fs.readFileSync(path.join(ROOT, 'cases', entry.file), 'utf8'));
  c.guide.questions.forEach(function (q) {
    var t = c.tests[q.id];

    t.accept.forEach(function (phrase) {
      SAME.forEach(function (m) {
        sameTries++;
        var out = L.matchAnswer(q, m[1](phrase)).result;
        if (out !== 'accept') gated.push(entry.id + '/' + q.id + ' "' + phrase + '" + ' + m[0] + ' -> ' + out);
      });
      NEAR.forEach(function (m) {
        var mutated = m[1](phrase);
        if (mutated === phrase) return;
        nearTries++;
        var out = L.matchAnswer(q, mutated).result;
        if (out !== 'accept') near.push(entry.id + '/' + q.id + ' "' + mutated + '" (' + m[0] + ' of "' + phrase + '") -> ' + out);
      });
    });

    // a phrase the case says must lose must not be accepted, even wrapped
    t.reject.forEach(function (phrase) {
      SAME.forEach(function (m) {
        if (L.matchAnswer(q, m[1](phrase)).result === 'accept') {
          falseAccepts.push(entry.id + '/' + q.id + ' "' + phrase + '" + ' + m[0]);
        }
      });
    });

    // typing question 1's answer into question 3 — reported, not gated
    c.guide.questions.forEach(function (other) {
      if (other === q) return;
      c.tests[other.id].accept.slice(0, 4).forEach(function (phrase) {
        if (L.matchAnswer(q, phrase).result === 'accept') {
          bleed.push(entry.id + ': ' + other.id + ' "' + phrase + '" also passes as ' + q.id);
        }
      });
    });
  });
});

function pct(hit, total) { return total ? Math.round((100 * hit) / total) + '%' : 'n/a'; }

console.log('fairness — accepted phrasings, mutated and replayed');
console.log('  same answer, different typing : ' + pct(sameTries - gated.length, sameTries) +
  '  (' + (sameTries - gated.length) + '/' + sameTries + ')');
console.log('  typo or truncation (not gated): ' + pct(nearTries - near.length, nearTries) +
  '  (' + (nearTries - near.length) + '/' + nearTries + ')');
console.log('  bad answers that slipped through: ' + falseAccepts.length);
console.log('  answer for another question that passes: ' + bleed.length);

if (gated.length) { console.log('\nREFUSED A RIGHT ANSWER (gated):'); gated.forEach(function (x) { console.log('  ' + strip(x)); }); }
if (falseAccepts.length) { console.log('\nWRONG ANSWER ACCEPTED (gated):'); falseAccepts.forEach(function (x) { console.log('  ' + strip(x)); }); }
if (LIST_ALL && near.length) { console.log('\nneeded more than a nudge was asked for: ' + near.length + '; showing the first 12:'); near.slice(0, 12).forEach(function (x) { console.log('  ' + strip(x)); }); }
if (LIST_ALL && bleed.length) { console.log('\ncross-question bleed:'); bleed.forEach(function (x) { console.log('  ' + strip(x)); }); }

if (gated.length || falseAccepts.length) {
  console.log('\nFAIL — the parser refused a right answer, or accepted one the case says is wrong');
  process.exit(1);
}
console.log('\nOK — every phrasing accepts the same answer however it is typed');
