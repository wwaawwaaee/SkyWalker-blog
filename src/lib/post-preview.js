document.querySelectorAll('[data-preview-posts]').forEach((section) => {
  const posts = JSON.parse(section.dataset.previewPosts);
  const rows = section.querySelectorAll('[data-preview-index]');
  const stage = section.querySelector('.preview-stage');
  if (!stage) return;

  let image = stage.querySelector('.preview-image');
  const labels = stage.querySelector('.preview-labels');
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let pending;
  let active = 0;

  function render(index) {
    clearTimeout(pending);
    if (active === index) return;

    const post = posts[index];
    rows[active].classList.remove('active');
    rows[index].classList.add('active');
    active = index;
    stage.href = '/blog/' + post.slug;
    stage.querySelectorAll('.preview-date [data-lang]').forEach((date) => {
      date.textContent = post.dateLabel[date.dataset.lang];
    });
    stage.querySelector('.preview-title').textContent = post.title;
    stage.querySelector('.preview-excerpt').textContent = post.excerpt;
    labels.replaceChildren(...post.labels.map((label) => {
      const pill = document.createElement('span');
      pill.className = 'label-pill';
      pill.textContent = label;
      return pill;
    }));

    // Match the cover slot to the selected post immediately, even on a slow connection.
    const next = new Image();
    next.className = image.className;
    next.alt = image.alt;
    next.style.visibility = 'hidden';
    next.addEventListener('load', () => {
      // A previous request may finish after the pointer has moved to another post.
      if (image !== next) return;
      next.style.visibility = '';
      if (!reducedMotion.matches) {
        next.animate([{ opacity: 0.55 }, { opacity: 1 }], { duration: 190, easing: 'ease-out' });
      }
    }, { once: true });
    image.replaceWith(next);
    image = next;
    if (post.cover) next.src = post.cover;
  }

  rows.forEach((row, index) => {
    row.addEventListener('pointerenter', (event) => {
      if (hover.matches && event.pointerType !== 'touch') {
        pending = setTimeout(() => render(index), 150);
      }
    });
    row.addEventListener('pointerleave', () => clearTimeout(pending));
    row.addEventListener('focusin', () => render(index));
  });
});
