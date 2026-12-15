// BRAND WALL HOVER LABELS (try-out)
// On mouse over a brand tile, show what we have made for that client: one label per product with a case
// (CineGame, Programmatic, CineFun, Pitch), in the same colours as the labels on the case cards.
// Works on the front page wall (#brandWall) and on all-brands.html (#allBrands).
// To remove it again: delete this file and the <script src="assets/js/brand-labels.js"> line in index.html
// and all-brands.html. Nothing else depends on it.
// Needs siteCases (cases.js), searchText, caseMatches and categoryColor (cases-data.js).
(function () {
    const ORDER = ['CineGame', 'Programmatic', 'CineFun', 'Pitch'];

    const style = document.createElement('style');
    style.textContent = `
        @media (hover: hover) and (pointer: fine) {
            /* On mouse over the logo moves up and the labels come in at the bottom of the tile. With labels on two
               rows (narrow tiles) the logo moves further up and gets a bit smaller, so they never cover it */
            .brand-cell.has-labels > :not(.brand-labels) { transition: transform 300ms cubic-bezier(0.2, 0.8, 0.2, 1); }
            .brand-cell.has-labels:hover > :not(.brand-labels) { transform: translateY(calc(var(--lift, 24px) / -2)) scale(var(--shrink, 1)); }
            .brand-labels { position: absolute; left: 6px; right: 6px; bottom: 8px; display: flex; flex-wrap: wrap;
                justify-content: center; gap: 4px; opacity: 0; transform: translateY(6px); pointer-events: none;
                transition: opacity 250ms linear, transform 300ms cubic-bezier(0.2, 0.8, 0.2, 1); }
            .brand-cell:hover .brand-labels { opacity: 1; transform: none; }
            .brand-labels span { padding: 2px 6px; border-radius: 4px; font-size: 9px; line-height: 1.3; font-weight: 700;
                text-transform: uppercase; letter-spacing: 0.1em; white-space: nowrap; }
        }
        @media not ((hover: hover) and (pointer: fine)) { .brand-labels { display: none; } }
    `;
    document.head.appendChild(style);

    const cache = {};
    function labelsFor(name) {
        if (cache[name]) return cache[name];
        const term = searchText(name);
        const cats = new Set(siteCases.filter(c => caseMatches(c, term)).map(c => c.category));
        return (cache[name] = ORDER.filter(cat => cats.has(cat)));
    }

    // Adds or updates the labels of one tile; the front page swaps brands in a tile, so this follows its title
    function label(cell) {
        const name = cell.getAttribute('title');
        if (!name || cell.dataset.labelsFor === name) return;
        cell.dataset.labelsFor = name;
        cell.querySelector(':scope > .brand-labels')?.remove();
        const cats = labelsFor(name);
        cell.classList.toggle('has-labels', cats.length > 0);
        if (!cats.length) return;
        if (getComputedStyle(cell).position === 'static') cell.style.position = 'relative';
        const box = document.createElement('span');
        box.className = 'brand-labels';
        box.setAttribute('aria-hidden', 'true');
        box.innerHTML = cats.map(cat => `<span style="background-color: ${categoryColor(cat)}40; color: ${categoryColor(cat)}">${cat}</span>`).join('');
        cell.appendChild(box);
        // How far the logo moves up: the height the labels take, measured when the mouse comes in
        if (cell.dataset.labelsLift) return;
        cell.dataset.labelsLift = '1';
        cell.addEventListener('mouseenter', () => {
            const box = cell.querySelector(':scope > .brand-labels');
            if (!box) return;
            const h = box.offsetHeight + 8;
            cell.style.setProperty('--lift', `${h}px`);
            cell.style.setProperty('--shrink', h > 30 ? '0.8' : '0.92');
        });
    }

    ['brandWall', 'allBrands'].forEach(id => {
        const wall = document.getElementById(id);
        if (!wall) return;
        const run = () => wall.querySelectorAll('.brand-cell').forEach(label);
        run();
        new MutationObserver(run).observe(wall, { childList: true, subtree: true, attributes: true, attributeFilter: ['title'] });
    });
})();
