/* ============================================================
   BODY MAP — front and back figures, muscles colored by recovery.
   Each figure is drawn as its right half and mirrored, so the two
   sides always match. Simplified shapes, not an anatomy chart.
   ============================================================ */

const BodyMap = {
  render(percents) {
    const fill = (m) => (m ? Recovery.colorFor(percents[m] ?? 100) : 'var(--body)');
    const part = (d, m) => `<path d="${d}" fill="${fill(m)}">${m ? `<title>${m}: ${percents[m] ?? 100}%</title>` : ''}</path>`;

    // Shared outline pieces, center line at x = 0.
    const base = [
      'M0 6 C9 6 12 13 11.5 21 C11 29 6 34 0 34Z',                                   // head
      'M0 32 L6 32 L7 42 L0 44Z',                                                       // neck
      'M35.5 90 C39 91 42 95 42.5 101 L45 123 C45.5 127 41 128 40 124 L33 103 C32 98 32.5 92 35.5 90Z', // forearm
      'M41 128 C45 127 47 131 46.5 136 C46 141 42 142 41 137Z',                       // hand
      'M9 218 L18 218 L22 224 C22 226 20 227 18 227 L9 227Z'                            // foot
    ];
    const upperArm = 'M29.5 57 C34 58 37 63 38 70 L40 86 C38 90 33 90 31 86 L27 69 C26 64 27 59 29.5 57Z';
    const shoulder = 'M17 44 C26 43 34 48 35.5 56 C36 59 33 59 30 56 C26 53 21 52 16 51Z';
    const front = [
      [shoulder, 'Shoulders'],
      ['M1 48 L15 52 C21 53 26 56 26 61 C26 69 19 74 11 74 C6 74 2 72 1 70Z', 'Chest'],
      [upperArm, 'Biceps'],
      ['M1 74 L12 76 C14 86 13 100 10 112 L1 118Z', 'Abs'],
      ['M14 76 L23 72 C22 84 22 94 25 108 L13 111 C15 99 16 88 14 76Z', null],
      ['M12 113 L25 110 C28 126 27 146 21 163 C18 168 12 168 10 163 C5 146 3 131 2 121Z', 'Quads'],
      ['M11 170 L20 170 C24 182 22 200 18 216 L10 216 C7 200 7 184 11 170Z', 'Calves']
    ];
    const back = [
      [shoulder, 'Shoulders'],
      ['M1 44 L15 52 C22 54 26 57 26 63 C26 78 21 88 13 98 L1 104Z', 'Back'],
      [upperArm, 'Triceps'],
      ['M15 98 L23 86 C22 94 23 98 24 103 L13 103Z', null],
      ['M1 106 L13 105 L24.5 105 C28 114 26 126 18 129 C10 131 2 128 1 124Z', 'Glutes'],
      ['M3 131 C11 134 20 133 26 128 C27 142 25 154 21 163 C18 168 12 168 10 163 C6 152 4 141 3 131Z', 'Hamstrings'],
      ['M11 170 L20 170 C25 182 23 200 18 216 L10 216 C6 200 6 184 11 170Z', 'Calves']
    ];
    const figure = (parts, cx, label) => {
      const half = base.map(d => part(d, null)).join('') + parts.map(([d, m]) => part(d, m)).join('');
      return `<g transform="translate(${cx} 0)"><g>${half}</g><g transform="scale(-1 1)">${half}</g>
        <text x="0" y="246" text-anchor="middle">${label}</text></g>`;
    };
    return `<svg class="bodymap" viewBox="0 0 260 252" role="img" aria-label="Front and back muscle recovery map">
      ${figure(front, 66, 'Front')}${figure(back, 194, 'Back')}
    </svg>`;
  }
};
