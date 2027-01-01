(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let root, hint, controls, entering = false, finished = false;

  function removeListeners() {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('click', onClick);
  }

  function enter() {
    if (entering || finished) return;
    entering = true;
    removeListeners();
    if (reducedMotion) {
      leaving();
      controls.skip();
    } else controls.enter();
  }

  function onKey(event) {
    if (event.repeat || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
    if (['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'Escape', 'CapsLock', 'NumLock', 'ScrollLock', 'ContextMenu', 'Unidentified'].includes(event.key) || /^F\d+$/.test(event.key)) return;
    if (event.target.closest('#loader,.orientation-hint,input,textarea,select,[contenteditable="true"]')) return;
    event.preventDefault();
    enter();
  }

  function onClick(event) {
    if (event.button !== 0 || event.target.closest('#loader,.orientation-hint,a,input,textarea,select,[contenteditable="true"]')) return;
    enter();
  }

  function leaving() {
    hint.remove();
    root.classList.add('leaving');
    root.inert = true;
    removeListeners();
  }

  function arrived() {
    if (finished) return;
    finished = true;
    removeListeners();
    root?.remove();
    hint?.remove();
    document.body.dataset.entranceState = 'arrived';

  }

  function mount(api) {
    if (root) return;
    controls = api;
    root = document.createElement('section');
    root.className = 'portfolio-entrance';
    root.setAttribute('aria-label', 'Welcome to Ning’s portfolio');
    root.innerHTML = `
      <div class="entrance-shade"></div>
      <div class="entrance-copy">
        <h1>Ning <em>Ye</em></h1>
        <button class="entrance-prompt" type="button">
          <span class="entrance-desktop">Enter →</span>
          <span class="entrance-touch">Enter →</span>
        </button>
      </div>`;
    hint = document.createElement('aside');
    hint.className = 'orientation-hint';
    hint.innerHTML = `
      <svg width="30" height="30" viewBox="0 0 32 32" fill="none" stroke="currentColor"
        stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="4" y="12" width="24" height="15" rx="3"/>
        <path d="M24 18v3M7 8a11 11 0 0 1 17 0m-5 0h5V3"/>
      </svg>
      <span>Rotate to landscape for a wider view.</span>
      <button type="button" aria-label="Dismiss landscape tip">
        <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <path d="M3 3l10 10M13 3 3 13"/>
        </svg>
      </button>`;
    hint.querySelector('button').addEventListener('click', () => {
      hint.remove();
      root.querySelector('.entrance-prompt').focus({ preventScroll: true });
    });
    document.body.append(root, hint);
    root.querySelector('button').addEventListener('click', enter);
    window.addEventListener('keydown', onKey);
    window.addEventListener('click', onClick);
    document.body.dataset.entranceState = 'ready';
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('ready')));
  }

  window.siteEntrance = { reducedMotion, mount, leaving, arrived };
})();
