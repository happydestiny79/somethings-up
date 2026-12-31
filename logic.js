/* Something's Up — pure rules. No DOM. Runs in Node (module.exports) and in the page (window.Logic). */
(function (root) {
  'use strict';

  var MIN_WORDS = 2;
  var MIN_SECONDS = 60;
  var STALL_OPENS = 3;
  var STALL_REJECTS = 2;
  var TYPES = ['messages', 'photos', 'notes', 'calendar', 'locked'];

  function norm(s) {
    return String(s == null ? '' : s)
      .toLowerCase()
      .replace(/[^a-z0-9'\s]/g, ' ')
      .replace(/'/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function has(hay, needle) {
    var n = norm(needle);
    return n.length > 0 && hay.indexOf(n) !== -1;
  }

  // An accept item is either one substring or an array where every substring must appear.
  function itemMatches(hay, item) {
    if (Array.isArray(item)) {
      if (!item.length) return false;
      for (var i = 0; i < item.length; i++) {
        if (!item[i] || !has(hay, item[i])) return false;
      }
      return true;
    }
    return !!item && has(hay, item);
  }

  // A reject/partial "contains" is any-of: one hit is enough.
  function anyMatches(hay, item) {
    if (Array.isArray(item)) {
      if (!item.length) return false;
      for (var i = 0; i < item.length; i++) {
        if (item[i] && has(hay, item[i])) return true;
      }
      return false;
    }
    return !!item && has(hay, item);
  }

  // A named reject wins over a right-sounding phrase first: "I'd tell her nothing at all" contains
  // "tell her", but it is the one answer the game is against. Then accept -> partial -> default.
  function matchAnswer(q, text) {
    var hay = norm(text);
    if (!hay || hay.split(' ').length < MIN_WORDS) {
      return { result: 'short', text: 'Say it in a few words. One word is not an answer.' };
    }
    var i;
    for (i = 0; i < (q.reject || []).length; i++) {
      if (anyMatches(hay, q.reject[i].contains)) return { result: 'reject', text: q.reject[i].text };
    }
    for (i = 0; i < (q.accept || []).length; i++) {
      if (itemMatches(hay, q.accept[i])) return { result: 'accept', text: q.acceptText || 'Yes.' };
    }
    for (i = 0; i < (q.partial || []).length; i++) {
      if (anyMatches(hay, q.partial[i].contains)) return { result: 'partial', text: q.partial[i].text };
    }
    return { result: 'reject', text: q.rejectText || 'Not it. The phone has more to say.' };
  }

  function hintsShown(q, opened) {
    var seen = opened || [];
    var n = 0;
    for (var i = 0; i < (q.hints || []).length; i++) {
      if (seen.indexOf(q.id + ':' + i) === -1) break;
      n++;
    }
    return n;
  }

  // The ladder is sequential: rung 3 stays hidden until 1 and 2 have been opened.
  function nextHint(q, opened) {
    var n = hintsShown(q, opened);
    if (n >= (q.hints || []).length) return null;
    return { index: n, text: q.hints[n] };
  }

  // Ask-timing: a nudge is offered only after the session shows a stall, never in the first minute.
  function isStalled(s) {
    if (!s || !s.question) return false;
    if ((s.elapsedSecs || 0) < (s.minSeconds == null ? MIN_SECONDS : s.minSeconds)) return false;
    var maxOpen = 0;
    var opens = s.opens || {};
    for (var k in opens) {
      if (Object.prototype.hasOwnProperty.call(opens, k) && opens[k] > maxOpen) maxOpen = opens[k];
    }
    var rejects = (s.rejectsByQ || {})[s.question.id] || 0;
    return maxOpen >= STALL_OPENS || rejects >= STALL_REJECTS;
  }

  function clueItem(c, clue) {
    if (!clue) return null;
    var parts = String(clue).split('/');
    var apps = (c && c.phone && c.phone.apps) || [];
    for (var i = 0; i < apps.length; i++) {
      if (apps[i].id !== parts[0]) continue;
      var items = apps[i].notes || apps[i].threads || apps[i].items || apps[i].days || [];
      for (var j = 0; j < items.length; j++) {
        if (items[j].id === parts[1]) return items[j];
      }
    }
    return null;
  }

  function clueText(c, clue) {
    var it = clueItem(c, clue);
    if (!it) return '';
    return (it.lines || it.messages || []).map(function (x) {
      return typeof x === 'string' ? x : (x.text || '');
    }).join(' ');
  }

  function validateCase(c) {
    var e = [];
    if (!c || !c.id) e.push('case.id missing');
    if (!c || !c.title) e.push('case.title missing');

    var qs = (c && c.guide && c.guide.questions) || [];
    if (qs.length !== 3) e.push('expected 3 questions, got ' + qs.length);
    var seenQ = {};
    qs.forEach(function (q) {
      if (!q.id) e.push('question without id');
      if (seenQ[q.id]) e.push('duplicate question id ' + q.id);
      seenQ[q.id] = 1;
      if (!q.prompt) e.push(q.id + ': no prompt');
      if (!q.short) e.push(q.id + ': no short label for the ending recap');
      if (!q.accept || !q.accept.length) e.push(q.id + ': empty accept list — unsolvable');
      (q.accept || []).forEach(function (a) {
        if (Array.isArray(a)) {
          if (!a.length) e.push(q.id + ': empty accept group');
          a.forEach(function (t) { if (!t) e.push(q.id + ': empty term in accept group'); });
        } else if (!a) e.push(q.id + ': empty accept term');
      });
      if (!q.hints || q.hints.length !== 3) e.push(q.id + ': needs exactly 3 hints');
      (q.hints || []).forEach(function (h, i) { if (!h) e.push(q.id + ': hint ' + (i + 1) + ' is empty'); });
      (q.partial || []).forEach(function (p) {
        if (!p.contains || !p.text) e.push(q.id + ': partial needs contains + text');
      });
      (q.reject || []).forEach(function (p) {
        if (!p.contains || !p.text) e.push(q.id + ': reject needs contains + text');
      });
    });

    var apps = (c && c.phone && c.phone.apps) || [];
    if (!apps.length) e.push('no apps on the phone');
    var seenA = {};
    apps.forEach(function (a) {
      if (!a.id) e.push('app without id');
      if (seenA[a.id]) e.push('duplicate app id ' + a.id);
      seenA[a.id] = 1;
      if (TYPES.indexOf(a.type) === -1) e.push('unknown app type ' + a.type);
      if (a.type === 'locked') {
        if (!/^\d{4}$/.test(String(a.code || ''))) e.push(a.id + ': code must be 4 digits');
        var it = clueItem(c, a.clue);
        if (!it) e.push(a.id + ': clue does not resolve (' + a.clue + ')');
        else if (clueText(c, a.clue).indexOf(String(a.code)) === -1) {
          e.push(a.id + ': code ' + a.code + ' is not stated in its clue');
        }
      }
    });

    if (!c || !c.epilogue || !(c.epilogue.lines || []).length) e.push('epilogue missing');
    if (c && c.epilogue && !c.epilogue.thread) e.push('epilogue.thread missing — it has to name the thread it lands in');

    // Every case ships its own phrasings: a case that cannot show 5 ways to be right is not finished.
    var tests = (c && c.tests) || {};
    var seenT = {};
    qs.forEach(function (q) {
      var t = tests[q.id];
      if (!t) { e.push(q.id + ': no tests block'); return; }
      seenT[q.id] = 1;
      if (!t.accept || t.accept.length < 5) e.push(q.id + ': needs at least 5 accepted phrasings in tests');
      (t.accept || []).forEach(function (p) { if (!p || typeof p !== 'string') e.push(q.id + ': bad test phrasing'); });
      if (!t.reject || !t.reject.length) e.push(q.id + ': needs at least 1 rejected phrasing in tests');
    });
    Object.keys(tests).forEach(function (k) {
      if (!seenT[k]) e.push('tests block for unknown question ' + k);
    });

    return { ok: e.length === 0, errors: e };
  }

  // cases.json is the shelf: unique ids, every file listed once.
  function validateManifest(m) {
    var e = [];
    var list = (m && m.cases) || [];
    if (list.length < 1) e.push('manifest has no cases');
    var seen = {};
    list.forEach(function (c) {
      if (!c.id) e.push('case entry without id');
      if (seen[c.id]) e.push('duplicate case id ' + c.id);
      seen[c.id] = 1;
      if (!c.file) e.push(c.id + ': no file');
      if (!c.title) e.push(c.id + ': no title');
      if (!c.blurb) e.push(c.id + ': no blurb for the picker');
    });
    return { ok: e.length === 0, errors: e };
  }

  var Logic = {
    norm: norm,
    itemMatches: itemMatches,
    matchAnswer: matchAnswer,
    hintsShown: hintsShown,
    nextHint: nextHint,
    isStalled: isStalled,
    clueItem: clueItem,
    clueText: clueText,
    validateCase: validateCase,
    validateManifest: validateManifest,
    MIN_WORDS: MIN_WORDS,
    MIN_SECONDS: MIN_SECONDS,
    STALL_OPENS: STALL_OPENS,
    STALL_REJECTS: STALL_REJECTS,
    TYPES: TYPES
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
  else root.Logic = Logic;
})(typeof window !== 'undefined' ? window : this);
