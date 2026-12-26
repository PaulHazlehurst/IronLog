/* ============================================================
   SUPERSETS — two exercises, done back to back
   ------------------------------------------------------------
   Two slots on the same day that share a `superset` id are a
   pair. If one of them is removed, moved or replaced by an older
   version of the app, the other simply counts as unpaired, so a
   leftover id never breaks a workout.
   ============================================================ */

const Supersets = {
  partner(ex, list) {
    if (!ex?.superset) return null;
    const pair = list.filter(e => e.superset === ex.superset);
    return pair.length === 2 ? pair.find(e => e.id !== ex.id) || null : null;
  },

  unpair(list, id) {
    const key = list.find(e => e.id === id)?.superset;
    return key ? list.map(e => (e.superset === key ? { ...e, superset: null } : e)) : list;
  },

  // The pair keeps the earlier one's place, with the other right after it.
  pair(list, idA, idB) {
    const free = Supersets.unpair(Supersets.unpair(list, idA), idB);
    const [first, second] = free.filter(e => e.id === idA || e.id === idB);
    const key = uid();
    return free.filter(e => e !== second).flatMap(e => (e === first ? [{ ...first, superset: key }, { ...second, superset: key }] : [e]));
  },

  // The day as blocks, so a pair moves as one.
  blocks(list) {
    const seen = new Set();
    return list.flatMap(e => {
      if (seen.has(e.id)) return [];
      const mate = Supersets.partner(e, list);
      [e, mate].forEach(x => x && seen.add(x.id));
      return [mate ? [e, mate] : [e]];
    });
  },
  // Returns the new order, or null at the end of the list.
  move(list, id, dir) {
    const blocks = Supersets.blocks(list);
    const at = blocks.findIndex(b => b.some(e => e.id === id)), to = at + dir;
    if (to < 0 || to >= blocks.length) return null;
    [blocks[at], blocks[to]] = [blocks[to], blocks[at]];
    return blocks.flat();
  },
  flipOrder(list, id) {
    return Supersets.blocks(list).flatMap(b => (b.some(e => e.id === id) ? [...b].reverse() : b));
  },

  /* ---------------- DURING A WORKOUT ---------------- */
  partnerIdx(items, idx) {
    const mate = Supersets.partner(items[idx]?.ex, items.map(i => i.ex));
    return mate ? items.findIndex(i => i.ex.id === mate.id) : -1;
  },

  // What happens after a set is logged on `me`: go straight to the other
  // one while it's a set behind, and rest once both have done the round.
  afterSet(me, mate) {
    const mateLeft = mate.done < mate.rows.length, meLeft = me.done < me.rows.length;
    return { flip: mateLeft && (mate.done <= me.done || !meLeft), rest: !(mateLeft && mate.done < me.done) };
  },

  // Whose turn it is when you come back to a half-finished pair.
  turn(items, idx) {
    const mateIdx = Supersets.partnerIdx(items, idx);
    if (mateIdx === -1) return idx;
    const me = items[idx], mate = items[mateIdx];
    return mate.done < mate.rows.length && mate.done < me.done ? mateIdx : idx;
  },

  restSeconds(...exercises) { return Math.max(...exercises.map(e => Progression.suggestedRestSeconds(e.repLow, e.type))); },

  // Rest a pair saves over doing the same sets one exercise at a time.
  secondsSaved(items) {
    return items.reduce((a, item, idx) => {
      const mateIdx = Supersets.partnerIdx(items, idx);
      if (mateIdx <= idx) return a;
      const mate = items[mateIdx], left = i => i.rows.length - i.done;
      return a + Math.min(left(item), left(mate)) * Math.min(Supersets.restSeconds(item.ex), Supersets.restSeconds(mate.ex));
    }, 0);
  },

  stripHTML(items, idx) {
    const mateIdx = Supersets.partnerIdx(items, idx);
    if (mateIdx === -1) return '';
    return `<div class="superset-strip"><div class="segmented" role="group" aria-label="Superset">${[idx, mateIdx].sort((a, b) => a - b).map(i => `<button data-pair="${i}" class="${i === idx ? 'active' : ''}" aria-pressed="${i === idx}">${escapeHtml(items[i].ex.name)}<span></span></button>`).join('')}</div><p>Superset: one set of each, then rest.</p></div>`;
  },

  // Class for a row in a list, to draw the two as one group.
  rowClass(ex, list) {
    const mate = Supersets.partner(ex, list);
    if (!mate) return '';
    const at = list.findIndex(e => e.id === ex.id), other = list.findIndex(e => e.id === mate.id);
    return other === at + 1 ? ' pair-top' : other === at - 1 ? ' pair-end' : '';
  }
};

// The menu entries for one exercise, used by Plan and the logger.
// `apply` gets the day's new list.
function supersetOptions(ex, list, apply) {
  const mate = Supersets.partner(ex, list);
  if (mate) return [[`Stop the superset with ${escapeHtml(mate.name)}`, 'Both stay on this day', () => { apply(Supersets.unpair(list, ex.id)); toast('No longer a superset.'); }]];
  const others = list.filter(e => e.id !== ex.id);
  if (!others.length) return [];
  return [['Make it a superset', 'Pair it with another exercise and flip between them', () => {
    openActionSheet(`Superset ${escapeHtml(ex.name)} with`, others.map(o => {
      const taken = Supersets.partner(o, list);
      return [escapeHtml(o.name), escapeHtml(o.muscle) + (taken ? `. Now paired with ${escapeHtml(taken.name)}` : ''), () => { apply(Supersets.pair(list, ex.id, o.id)); toast('Superset saved.'); }];
    }));
  }]];
}
