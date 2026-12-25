/* ============================================================
   CHARTS — tiny dependency-free SVG line chart and meter bar
   ============================================================ */

const Charts = {
  // Draws a single-series trend into `el`. Drag or tap to read any point.
  // points: [{ date: 'YYYY-MM-DD', y: number }]
  mountLine(el, points, { unit = '', label = '', minStep = 1, empty = 'Log this exercise to start its trend.', one = 'One more session and your trend line starts here.' } = {}) {
    if (points.length < 2) {
      el.innerHTML = `<p class="empty-state">${points.length ? one : empty}</p>`;
      return;
    }
    const width = Math.max(280, el.clientWidth || 350), height = 190;
    const pad = { top: 26, right: 14, bottom: 24, left: minStep < 1 ? 44 : 34 };
    const innerW = width - pad.left - pad.right, innerH = height - pad.top - pad.bottom;
    const ys = points.map(p => p.y);
    const span = Math.max(...ys) - Math.min(...ys);
    const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200].find(s => s >= minStep && span / s <= 3) || 500;
    const min = Math.floor((Math.min(...ys) - step * 0.2) / step) * step;
    const max = Math.ceil((Math.max(...ys) + step * 0.2) / step) * step;
    const X = i => pad.left + (i / (points.length - 1)) * innerW;
    const Y = v => pad.top + innerH - ((v - min) / (max - min)) * innerH;
    const day = d => new Date(d + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

    let grid = '';
    for (let v = min; v <= max + step / 2; v += step) {
      grid += `<line x1="${pad.left}" x2="${width - pad.right}" y1="${Y(v)}" y2="${Y(v)}" class="chart-grid"/>
        <text x="${pad.left - 8}" y="${Y(v)}" text-anchor="end" dominant-baseline="central">${Math.round(v * 10) / 10}</text>`;
    }
    const line = points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
    const last = points.length - 1;
    el.innerHTML = `
      <svg class="chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(label)}: from ${points[0].y} ${unit} on ${day(points[0].date)} to ${points[last].y} ${unit} on ${day(points[last].date)}">
        ${grid}
        <path d="${line}" class="chart-line"/>
        <text x="${pad.left}" y="${height - 4}">${day(points[0].date)}</text>
        <text x="${width - pad.right}" y="${height - 4}" text-anchor="end">${day(points[last].date)}</text>
        <line class="chart-cross" y1="${pad.top}" y2="${pad.top + innerH}"/>
        <circle class="chart-dot" r="5"/>
        <text class="chart-read" y="12"></text>
      </svg>`;

    const svg = el.firstElementChild;
    const cross = svg.querySelector('.chart-cross'), dot = svg.querySelector('.chart-dot'), read = svg.querySelector('.chart-read');
    const show = (i, touching) => {
      const x = X(i);
      cross.setAttribute('x1', x); cross.setAttribute('x2', x);
      cross.style.opacity = touching ? 1 : 0;
      dot.setAttribute('cx', x); dot.setAttribute('cy', Y(points[i].y));
      read.textContent = touching ? `${points[i].y} ${unit}, ${day(points[i].date)}` : '';
      read.setAttribute('x', Math.min(Math.max(x, pad.left + 45), width - pad.right - 45));
    };
    const move = (e) => {
      const box = svg.getBoundingClientRect();
      const x = ((e.clientX - box.left) / box.width) * width;
      show(Math.min(last, Math.max(0, Math.round(((x - pad.left) / innerW) * last))), true);
    };
    svg.addEventListener('pointerdown', move);
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerleave', () => show(last, false));
    show(last, false);
  },

  // A trend small enough to sit in a list row. Shape only, no scale, so it
  // always goes next to the numbers it summarises.
  spark(values, width = 84, height = 30) {
    if (values.length < 2) return '';
    const min = Math.min(...values), range = Math.max(...values) - min;
    const X = i => 3 + (i / (values.length - 1)) * (width - 7);
    const Y = v => range ? height - 4 - ((v - min) / range) * (height - 8) : height / 2;
    const d = values.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
    return `<svg class="spark" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true"><path d="${d}"/><circle cx="${X(values.length - 1)}" cy="${Y(values[values.length - 1])}" r="3"/></svg>`;
  },

  // Seven daily totals with a line for the goal. days: [{ label, value, full }]
  week(days, goal) {
    const max = Math.max(goal, ...days.map(d => d.value)) * 1.05;
    return `<div class="week-bars" style="--goal:${(goal / max) * 100}%">${days.map(d => `
      <div title="${d.full}"><i style="height:${(d.value / max) * 100}%" class="${d.value >= goal ? 'met' : ''}"></i><span>${d.label}</span></div>`).join('')}</div>`;
  },

  // simple horizontal bar for volume landmarks
  bar(value, max, color) {
    const pct = Math.min(100, Math.round((value / max) * 100));
    return `<div class="muscle-bar-track"><div class="muscle-bar-fill" style="width:${pct}%; background:${color};"></div></div>`;
  }
};
