(() => {
  const form = document.querySelector('form.weekly-attendance');
  if (!form) return;
  const pin = form.querySelector('input');
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!/^[0-9]{4}$/.test(pin.value)) return;
    const target = new URL(form.action);
    target.hash = new URLSearchParams({week: form.dataset.week, pin: pin.value});
    pin.value = '';
    location.assign(target.href);
  });
})();
