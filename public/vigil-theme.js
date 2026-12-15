// Applies the reader's saved light or dark theme before the page paints. A file, not inline: the site's
// Content-Security-Policy allows no inline script.
try{var t=localStorage.getItem('tic-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}
