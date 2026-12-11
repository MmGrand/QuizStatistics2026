const formatDate = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', timeZone: 'UTC' });

export function createSlider(games, label) {
  const slides = games.flatMap(game => game.photos.map(src => ({ game, src })));
  if (!slides.length) return null;
  const figure = document.createElement('figure');
  figure.className = 'album';
  figure.setAttribute('aria-roledescription', 'карусель');
  figure.setAttribute('aria-label', `Фотографии — ${label}`);
  figure.innerHTML = '<div class="photo-frame"><img loading="lazy" decoding="async" alt=""></div><figcaption class="caption" aria-live="polite"><time></time><span></span></figcaption>';
  const frame = figure.querySelector('.photo-frame');
  let image = frame.querySelector('img');
  const date = figure.querySelector('time');
  const title = figure.querySelector('.caption span');
  let index = 0;
  let request = 0;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const dots = [];

  async function show(next) {
    const direction = Math.sign(next - index);
    const ticket = ++request;
    index = (next + slides.length) % slides.length;
    const { game, src } = slides[index];
    if (image.hasAttribute('src') && image.getAttribute('src') !== src) {
      const incoming = new Image();
      incoming.src = src;
      try {
        await incoming.decode();
      } catch {
        // Если файл недоступен, браузер покажет альтернативный текст.
      }
      if (ticket !== request) return;
      const outgoing = image;
      // Быстрые нажатия могут прервать предыдущий переход.
      for (const layer of frame.querySelectorAll('img[aria-hidden]')) layer.remove();
      outgoing.getAnimations().forEach(animation => animation.cancel());
      outgoing.setAttribute('aria-hidden', 'true');
      outgoing.after(incoming);
      image = incoming;
      if (reducedMotion.matches) {
        outgoing.remove();
      } else {
        const timing = { duration: 420, easing: 'cubic-bezier(.22,.7,.25,1)' };
        outgoing.animate([{ transform: 'none' }, { transform: `translateX(${-direction * 8}%)` }], timing);
        const transition = incoming.animate([
          { opacity: 0, transform: `translateX(${direction * 12}%) scale(1.035)` },
          { opacity: 1, transform: 'none' }
        ], timing);
        transition.finished.then(() => outgoing.remove(), () => outgoing.remove());
      }
    } else if (!image.hasAttribute('src')) {
      image.src = src;
    }
    image.alt = `Фото с игры «${game.theme}», ${game.date}`;
    date.dateTime = game.date;
    date.textContent = formatDate.format(new Date(game.date));
    title.textContent = game.theme;
    dots.forEach((dot, i) => {
      if (i === index) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
  }
  function button(parent, css, label, content, action) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = css;
    control.setAttribute('aria-label', label);
    control.textContent = content;
    control.addEventListener('click', action);
    parent.append(control);
    return control;
  }
  if (slides.length > 1) {
    button(frame, 'slide-btn prev', 'Предыдущее фото', '←', () => show(index - 1));
    button(frame, 'slide-btn next', 'Следующее фото', '→', () => show(index + 1));
    const indicators = document.createElement('div');
    indicators.className = 'dots';
    figure.append(indicators);
    slides.forEach((_, i) => dots.push(button(indicators, 'dot', `Фото ${i + 1} из ${slides.length}`, '', () => show(i))));
    figure.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        show(index + (event.key === 'ArrowLeft' ? -1 : 1));
      }
    });
    // Учитываем направление жеста, чтобы вертикальная прокрутка не меняла кадр.
    let start;
    frame.addEventListener('touchstart', event => {
      start = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    frame.addEventListener('touchcancel', () => { start = null; });
    frame.addEventListener('touchend', event => {
      if (!start) return;
      const dx = event.changedTouches[0].clientX - start.clientX;
      const dy = event.changedTouches[0].clientY - start.clientY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) show(index + (dx < 0 ? 1 : -1));
      start = null;
    }, { passive: true });
  }
  show(0);
  return figure;
}
