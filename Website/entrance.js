(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let root, controls, entering = false, finished = false;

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
    if (event.target.closest('#loader,input,textarea,select,[contenteditable="true"]')) return;
    event.preventDefault();
    enter();
  }

  function onClick(event) {
    if (event.button !== 0 || event.target.closest('#loader,a,input,textarea,select,[contenteditable="true"]')) return;
    enter();
  }

  function leaving() {
    root.classList.add('leaving');
    root.inert = true;
    removeListeners();
  }

  function arrived() {
    if (finished) return;
    finished = true;
    removeListeners();
    root?.remove();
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
    document.body.append(root);
    root.querySelector('button').addEventListener('click', enter);
    window.addEventListener('keydown', onKey);
    window.addEventListener('click', onClick);
    document.body.dataset.entranceState = 'ready';
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('ready')));
  }

  window.siteEntrance = { reducedMotion, mount, leaving, arrived };
})();
