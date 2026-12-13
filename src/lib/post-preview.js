document.querySelectorAll('[data-preview-posts]').forEach((section) => {
  const posts = JSON.parse(section.dataset.previewPosts);
  const rows = section.querySelectorAll('[data-preview-index]');
  const stage = section.querySelector('.preview-stage');
  if (!stage) return;

  const image = stage.querySelector('.preview-image');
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

    // Keep the previous cover visible while the next one loads.
    const next = new Image();
    next.src = post.cover;
    next.decode().then(() => {
      if (active !== index) return;
      image.src = next.src;
      image.style.visibility = '';
      if (!reducedMotion.matches) {
        image.animate([{ opacity: 0.55 }, { opacity: 1 }], { duration: 190, easing: 'ease-out' });
      }
    }).catch(() => {
      if (active === index) image.style.visibility = 'hidden';
    });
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
