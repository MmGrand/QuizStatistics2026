// Высота страницы меняется при загрузке статистики и раскрытии списков.
export function startBeerAnimation() {
  const liquid = document.querySelector('.beer-fill');
  let pending = false;

  function draw() {
    pending = false;
    const distance = document.documentElement.scrollHeight - window.innerHeight;
    const progress = distance > 0 ? Math.min(1, Math.max(0, window.scrollY / distance)) : 0;
    // В начале видна пенная кромка, в конце остаётся небольшой слой на дне.
    liquid.style.transform = `translateY(${12 + progress * 82}%)`;
  }
  function schedule() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(draw);
    }
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  new ResizeObserver(schedule).observe(document.body);
  schedule();
}
