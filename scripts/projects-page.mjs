import { projects } from '../Website/project-data.mjs';
import { matchesCategory } from '../Website/project-catalogue.mjs';
import { bookLinks, bookMedia, playLabel } from '../Website/library/reading-content.mjs';

// Emit actual public content at build time. Keep private provenance fields and
// the Three.js application out of this page, including its client-side search.
const filters = [
  ['all', 'All', () => true],
  ['python', 'Python', p => p.stack.includes('Python')],
  ['js-ts', 'JS/TS', p => p.stack.some(t => t === 'JavaScript' || t === 'TypeScript')],
  ['flutter', 'Flutter', p => p.stack.includes('Flutter')],
  ['ml', 'Machine learning', p => matchesCategory(p, 'ml')],
  ['hackathon', 'Hackathon', p => ['hackathon', 'buildathon'].includes(p.eventType)],
  ['awarded', 'Awarded', p => matchesCategory(p, 'awarded')],
];

const escape = text => String(text).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const icons = {
  back: '<path d="m14 5-7 7 7 7"/>',
  arrow: '<path d="M5 19 19 5M6 5h13v13"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>',
  play: '<path d="M6 4v16l13-8Z" fill="currentColor"/>',
  close: '<path d="M6 6l12 12M6 18 18 6"/>',
  trophy: '<path d="M7 3h10v6a5 5 0 0 1-10 0Zm0 2H3v2a5 5 0 0 0 5 5m9-7h4v2a5 5 0 0 1-5 5m-4 2v5m-4 2h8m-7 0 1-2h4l1 2"/>',
  GitHub: '<circle cx="6" cy="5" r="2"/><circle cx="18" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><path d="M6 7v10M18 7c0 7-12 2-12 9"/>',
  Devpost: '<path d="M7 3h10l5 9-5 9H7l-5-9Zm3 5h2a4 4 0 0 1 0 8h-2Z"/>',
};
const icon = name => `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name] || icons.arrow}</svg>`;

function demoLink(project) {
  const media = bookMedia(project);
  if (!media) return '';
  const src = media.type === 'file' ? media.src.slice(1) : media.src;
  const caption = [media.context, media.description].filter(Boolean).join(' · ');
  return `<a class="demo" href="${escape(src)}" aria-label="${escape(playLabel(project, media))}"
      data-media="${media.type}" data-caption="${escape(caption)}">${icon('play')}Demo</a>`;
}

function card(project) {
  const tags = filters.filter(([, , match]) => match(project)).map(([key]) => key);
  const links = bookLinks(project).map(({ label, source, href }) => {
    const title = escape(`${label} · ${source}`);
    return `<a class="external" title="${title}" aria-label="${escape(project.title)} · ${title}" href="${escape(href)}"
        target="_blank" rel="noopener noreferrer">${icon(source)}</a>`;
  });
  const stack = project.stack.map(tech => {
    // Stable accent per technology, including future additions to the catalogue.
    const hue = [...tech].reduce((n, ch) => (n * 31 + ch.codePointAt(0)) % 360, 0);
    return `<li style="--h:${hue}">${escape(tech)}</li>`;
  });
  return `<article id="${escape(project.id)}" data-tags="${tags.join(' ')}" data-aliases="${escape((project.aliases || []).join(' '))}">
    <div class="top">
      <h2>${escape(project.title)}</h2>
      <div class="actions">${links.join('')}${demoLink(project)}</div>
    </div>
    <p class="event">${escape([project.event, project.year].filter(Boolean).join(' · '))}</p>
    <p class="summary">${escape(project.summary)}</p>
    ${project.honor ? `<p class="honor">${icon('trophy')}${escape(project.honor.label)}</p>` : ''}
    <ul class="stack" aria-label="Technologies">${stack.join(' ')}</ul>
  </article>`;
}

// This function is included verbatim in the static page and hashed by the
// release build. All catalogue content stays in the server-rendered elements.
function browse() {
  const controls = document.querySelector('.controls');
  const search = controls.querySelector('input');
  const tabs = [...controls.querySelectorAll('a')];
  const count = document.querySelector('output');
  const empty = document.querySelector('.empty');
  const normalize = s => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const cards = [...document.querySelectorAll('article')].map(card => {
    const tags = card.dataset.tags.split(' ');
    const categories = tabs.slice(1).filter(tab => tags.includes(tab.dataset.filter));
    const contents = [...card.querySelectorAll('h2, p, li'), ...categories].map(el => el.textContent);
    return { card, tags, text: normalize([card.dataset.aliases, ...contents].join(' ')) };
  });

  function render() {
    const params = new URLSearchParams(location.search);
    const selected = tabs.find(a => a.dataset.filter === params.get('filter')) || tabs[0];
    search.value = params.get('q') || '';
    const words = normalize(search.value).split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const { card, tags, text } of cards) {
      card.hidden = !tags.includes(selected.dataset.filter) || !words.every(word => text.includes(word));
      if (!card.hidden) shown++;
    }
    for (const a of tabs) {
      if (a === selected) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    empty.hidden = shown > 0;
    count.textContent = shown + (shown === 1 ? ' project' : ' projects');
  }

  function update(filter, query, push) {
    const url = new URL(location.href);
    url.hash = '';
    if (filter === 'all') url.searchParams.delete('filter');
    else url.searchParams.set('filter', filter);
    if (query) url.searchParams.set('q', query);
    else url.searchParams.delete('q');
    if (url.href !== location.href) {
      if (push) history.pushState(null, '', url);
      else history.replaceState(null, '', url);
    }
    render();
  }

  for (const tab of tabs) tab.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
    event.preventDefault();
    update(tab.dataset.filter, search.value, true);
  });
  search.addEventListener('input', () => update(controls.querySelector('[aria-current]').dataset.filter, search.value, false));
  empty.querySelector('button').addEventListener('click', () => { update('all', '', true); search.focus(); });
  const dialog = document.querySelector('dialog');
  addEventListener('popstate', () => { if (dialog.open) dialog.close(); render(); });
  render();
  controls.hidden = false;

  if (!dialog.showModal) return;
  const player = dialog.querySelector('video');
  const download = dialog.querySelector('.direct');
  const note = dialog.querySelector('.error');
  for (const link of document.querySelectorAll('[data-media="file"]')) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
      event.preventDefault();
      dialog.querySelector('h2').textContent = link.closest('article').querySelector('h2').textContent;
      dialog.querySelector('.caption').textContent = link.dataset.caption;
      download.href = link.href;
      note.hidden = true;
      player.src = link.href;
      dialog.showModal();
      player.play().catch(() => { /* Keep native controls available if playback requires another tap. */ });
    });
  }
  player.addEventListener('error', () => { if (dialog.open) note.hidden = false; });
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    player.pause();
    player.removeAttribute('src');
    player.load();
  });
}

export function projectsPage(catalogue = projects) {
  const tabs = filters.map(([key, label]) =>
    `<a href="?filter=${key}" data-filter="${key}">${escape(label)}</a>`);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <title>Projects · Ning Ye</title>
  <meta name="description" content="Browse Ning Ye’s projects, hackathon entries and demos in machine learning, web and mobile development.">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <style>${styles}</style>
</head>
<body id="top">
<main>
  <header>
    <a class="back" aria-label="Back to Ning Ye’s desk" href="/">${icon('back')}</a>
    <h1>Projects</h1>
    <span class="byline">Ning Ye</span>
    <a class="contact" href="/contact/">Contact</a>
  </header>
  <div class="controls" hidden>
    <nav aria-label="Filter projects">${tabs.join('')}</nav>
    <label>${icon('search')}<input type="search" aria-label="Search projects" placeholder="Search projects" autocomplete="off"></label>
  </div>
  <output class="sr" aria-live="polite"></output>
  <div class="empty" hidden>No matching projects. <button>Clear filters</button></div>
  <div class="grid">${catalogue.map(card).join('\n')}</div>
  <footer><a href="#top">Back to top ↑</a></footer>
</main>
<dialog aria-labelledby="demo-title" aria-describedby="caption">
  <div class="viewer">
    <div class="top"><h2 id="demo-title"></h2><button aria-label="Close demo" autofocus>${icon('close')}</button></div>
    <video aria-labelledby="demo-title" aria-describedby="caption" controls muted playsinline preload="none"></video>
    <p class="caption" id="caption"></p>
    <p class="error" role="alert" hidden>Video unavailable. <a class="direct">Open the video file</a></p>
  </div>
</dialog>
<script>(${browse})();</script>
</body>
</html>`;
}

const styles = `
  :root{color-scheme:dark;--gold:#ffce85;--line:#39393a;--sub:#aaa9ac}
  *{box-sizing:border-box}
  [hidden]{display:none!important}
  body{margin:0;background:#1a1b1e;color:#f6f3ee;font:16px/1.5 "Segoe UI",system-ui,sans-serif}
  main{width:min(1190px,91%);margin:clamp(2rem,6vw,5.5rem) auto 3rem}
  a,button{color:inherit;text-decoration:none}
  button,input{background:none;border:0;padding:0;font:inherit;color:inherit}
  button{cursor:pointer}
  a:focus-visible,button:focus-visible,label:focus-within{outline:2px solid var(--gold);outline-offset:4px}
  a:hover,button:hover{color:var(--gold)}
  p,h1,h2,ul{margin:0}
  header,.top,.actions,nav,.controls,.honor,.demo,label,.stack{display:flex;align-items:center}
  header{gap:clamp(.85rem,2vw,1.8rem);margin-bottom:clamp(1.3rem,3vw,2.4rem)}
  .back,.external,.viewer button{display:grid;place-items:center}
  .back{border-radius:50%;border:1px solid #676767;width:clamp(42px,4.6vw,60px);aspect-ratio:1;flex-shrink:0}
  .back svg{width:53%;height:auto}
  .back:hover{border-color:var(--gold)}
  h1{font:400 clamp(2.4rem,7.2vw,5rem)/1 Georgia,serif;letter-spacing:.025em;text-transform:uppercase}
  .contact{display:flex;min-height:44px;align-items:center;text-decoration:underline;text-underline-offset:4px}
  .byline{margin-left:auto;color:var(--gold);font:italic 1.65rem Georgia,serif}
  .controls{justify-content:space-between;margin-bottom:1.75rem;gap:.9rem 2rem;flex-wrap:wrap}
  nav{gap:0 clamp(1.1rem,2.5vw,2.3rem);flex-wrap:wrap}
  nav a{position:relative;display:grid;align-items:center;min-height:44px;color:#c7c6ca;font-weight:550}
  nav a[aria-current]{color:var(--gold)}
  nav a[aria-current]::after{content:'';position:absolute;inset:auto 0 0;height:2px;background:currentColor}
  label{gap:.65rem;background:#121316;border:1px solid var(--line);border-radius:8px;color:var(--sub);padding:0 .9rem;height:44px}
  input{outline:0;min-width:0;width:11rem;font-size:1rem;color:#fff}
  input::placeholder{color:var(--sub)}
  .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  .empty{color:var(--sub);padding:3rem 0;text-align:center}
  .empty button,.error a{color:var(--gold);text-decoration:underline}
  .grid{display:grid;gap:1.25rem;grid-template-columns:repeat(3,minmax(0,1fr))}
  article,.viewer{background:#101113;border:1px solid #303134;border-radius:16px}
  article{display:flex;flex-direction:column;padding:clamp(1.1rem,2vw,1.75rem);scroll-margin-top:2rem}
  article:hover,article:focus-within,article:target{border-color:#6c5a45}
  .top{gap:.5rem;justify-content:space-between;flex-wrap:wrap}
  h2{flex:1 1 7rem;overflow-wrap:anywhere;font-size:clamp(1.25rem,1.8vw,1.58rem);line-height:1.16;font-weight:640;letter-spacing:-.03em}
  .actions{gap:.15rem;color:#c3c4c6}
  .external{width:2rem;height:2.25rem}
  .demo{gap:.45rem;min-height:36px;font-size:.86rem;font-weight:600;padding:0 .75rem;margin-left:.35rem;border-radius:30px;background:#28292c;color:#f3f2ef}
  .demo svg{width:12px}
  .demo:hover{background:#40372d}
  .event{font-size:.865rem;color:var(--sub);margin-top:.35rem}
  .summary{font-size:.97rem;line-height:1.58;color:#d9d9da;margin-bottom:auto;padding-bottom:1.4rem}
  .summary::before{content:'';display:block;margin:1.12rem 0 1rem;height:1px;background:linear-gradient(90deg,#d9ac68 18%,#343333 18%)}
  .honor{gap:.5rem;color:var(--gold);font-weight:550;font-size:.86rem;line-height:1.4;margin-bottom:.85rem}
  .honor svg{width:18px;height:18px;flex-shrink:0}
  .stack{list-style:none;padding:0;gap:.45rem;flex-wrap:wrap}
  .stack li{background:hsl(var(--h) 32% 16%);color:hsl(var(--h) 71% 81%);border-radius:5px;font-weight:550;padding:.2rem .55rem;font-size:.78rem}
  footer{text-align:right;margin-top:1.6rem;color:var(--sub);font-size:.9rem}
  body:has(dialog[open]){overflow:hidden}
  dialog{border:0;background:none;color:inherit;padding:0;width:min(900px,95vw);max-width:95vw;max-height:94vh;max-height:94dvh;border-radius:16px}
  dialog::backdrop{background:#000c}
  .viewer{padding:1rem 1.25rem}
  .viewer button{width:44px;height:44px}
  video{display:block;width:100%;max-height:65vh;max-height:65dvh;margin:.8rem auto 1rem;background:black}
  .caption,.error{font-size:.94rem;color:#d8d8d8;margin:.4rem 0}
  @media(max-width:1100px){
    .grid{grid-template-columns:repeat(2,minmax(0,1fr))}
    nav{gap:0 1.1rem}
    .controls{column-gap:1rem}
    input{width:9rem}
  }
  @media(max-width:890px){label{width:100%}input{flex:1}}
  @media(max-width:715px){
    main{width:min(92%,540px)}
    .grid{grid-template-columns:1fr;gap:1rem}
    .byline{font-size:1.15rem}
    .controls{margin-bottom:1.2rem}
    nav{font-size:.95rem;gap:0 1.3rem}
    h2{font-size:1.42rem}
    article{padding:1.25rem}
    .demo{min-height:40px}
    .external{width:2.3rem;height:40px}
  }
  @media(max-width:470px){
    .byline{font-size:1.04rem}
    h1{font-size:9.6vw}
    nav{column-gap:1rem}
  }
  @media(max-width:510px){.byline{display:none}.contact{margin-left:auto;font-size:14px}header{gap:8px}h1{font-size:clamp(26px,8vw,38px)}}
  @media(max-width:370px){.top{align-items:flex-start}h2{flex-basis:100%}.viewer h2{flex-basis:60%}}
  /* Let the video use the short dimension of a horizontal phone. Keep its
     caption and close control visible alongside it through orientation changes. */
  @media(max-height:500px) and (min-aspect-ratio:3/2) and (min-width:500px){
    .viewer{display:grid;grid-template-columns:minmax(0,1fr) clamp(152px,25vw,230px);
      grid-template-rows:auto auto 1fr auto;column-gap:14px;padding:8px 12px}
    .viewer .top{display:contents}
    .viewer button{grid-area:1/2;justify-self:end}
    .viewer h2{grid-area:2/2;font-size:1.15rem}
    .viewer video{grid-area:1/1/5/2;height:calc(94vh - 20px);height:calc(94dvh - 20px);
      max-height:none;min-width:0;margin:0;object-fit:contain}
    .viewer .caption,.viewer .error{grid-column:2;font-size:.88rem}
  }
`;
