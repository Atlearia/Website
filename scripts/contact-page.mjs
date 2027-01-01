// Share the room's letter, limits and delivery logic without shipping WebGL.
export function contactPage(home) {
  const script = home.match(/<script id="letter-controller">([\s\S]*?)<\/script>/)?.[1];
  const address = script?.match(/const contactAddress = '([\w.@+-]+)'/)?.[1];
  const fields = home.match(/<div class="gb-body">([\s\S]*?)<\/div>\s*<\/div>/)?.[1]
    .replace(/<button [^>]*class="gb-modal-close"[^>]*>[^<]*<\/button>/, '');
  if (!script || !address || !fields || !fields.includes('id="gb-send"')) throw Error('Missing contact form');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <title>Contact · Ning Ye</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <style>${styles}</style>
</head>
<body>
<main>
  <nav><a href="/">Ning&nbsp;<em>Ye</em></a><a href="/projects/">Projects →</a></nav>
  <section>
    <h1>Write to me</h1>
    <div id="guestbook-modal" hidden>
      <div class="gb-body">${fields}</div>
    </div>
    <noscript>You can reach me by email.</noscript>
  </section>
  <footer>
    <noscript><a href="mailto:${address}">${address}</a></noscript>
  </footer>
</main>
<script>${script}
    // Keep an ordinary email link available even when scripts are disabled.
    // The CDN otherwise replaces static mail links with a script-dependent URL.
    const email = document.createElement('a');
    email.href = 'mailto:' + contactAddress;
    email.textContent = contactAddress;
    document.querySelector('footer').append(email);
    openGuestbook(false, false);
</script>
</body>
</html>`;
}

const styles = `
  *{box-sizing:border-box}
  body{margin:0;color:#f5e8cf;background:#161914;font:16px/1.5 system-ui,sans-serif}
  main{width:min(90%,620px);margin:0 auto;padding:clamp(16px,5svh,70px) 0}
  nav,.gb-footer{display:flex;align-items:center;gap:12px}
  nav{justify-content:space-between;margin-bottom:clamp(12px,4svh,42px)}
  a{color:inherit;text-underline-offset:.25em}
  nav a{display:flex;align-items:center;min-height:44px;text-decoration:none}
  nav a:first-child{font:28px Georgia,serif}
  nav em,nav a:hover,footer a{color:#efc586}
  section{background:linear-gradient(130deg,#fff1d2,#f4dfbb);color:#392613;padding:clamp(18px,5vw,44px);border-radius:4px;box-shadow:0 12px 32px #0003}
  h1{margin:0 0 24px;font:400 clamp(36px,7vw,50px)/1.1 Georgia,serif}
  .gb-body{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
  label{display:grid;gap:5px;font:18px Georgia,serif}
  input,textarea{width:100%;min-width:0;background:#fff7e57d;border:0;border-bottom:1px solid #977753;border-radius:0;color:#211307;padding:10px;font:16px/1.5 system-ui,sans-serif;scroll-margin:20px}
  input::placeholder,textarea::placeholder{color:#705639}
  textarea{min-height:124px;height:20svh;resize:vertical}
  .gb-message,.gb-footer{grid-column:1/-1}
  .gb-footer{flex-wrap:wrap;font-size:14px}
  #gb-status{order:1;flex:1 0 100%;font-size:16px}
  #gb-status:empty{display:none}
  .error{color:#862816}
  .success{color:#154728}
  #gb-send,#gb-draft.gb-send-btn{margin-left:auto;background:#183c2b;color:#fff4d8;text-decoration:none}
  button{min-height:46px;padding:8px 18px;font:17px Georgia,serif;cursor:pointer;background:transparent;border:0;border-radius:3px;color:inherit;text-decoration:underline;text-underline-offset:4px}
  button:disabled{opacity:.65}
  #gb-draft:not([hidden]):not(.gb-send-btn){padding-inline:0}
  .gb-footer:has(#gb-draft:not([hidden])) .gb-char-count{display:none}
  :focus-visible{outline:3px solid #326c57;outline-offset:3px}
  a:focus-visible{outline-color:#efc586}
  footer{text-align:center;margin:26px 0;overflow-wrap:anywhere}
  @media(max-width:500px){.gb-body{grid-template-columns:1fr;gap:15px}}
  @media(max-height:500px){main{padding-top:4px}h1{font-size:32px;margin-bottom:12px}.gb-body{gap:10px}textarea{min-height:92px}}
`;
