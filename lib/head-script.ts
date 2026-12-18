import { DATA_SAVER_KEY } from './client/after-load'
import { SESSION_COOKIE } from './session-cookie'

/**
 * Inline script that runs before first paint. Sets on <html>:
 *   data-motion  'ok' or 'reduce' (the visitor's motion preference)
 *   data-lite    '1' for data saver mode: the visitor turned it on, or the
 *                browser reports data saver or a 2G/3G-class connection
 *   data-auth    '1' when a session cookie is present, to pick header links
 */
export const HEAD_SCRIPT = `(function(){var d=document.documentElement;d.dataset.motion=matchMedia('(prefers-reduced-motion: reduce)').matches?'reduce':'ok';var lite=false;try{var s=localStorage.getItem(${JSON.stringify(DATA_SAVER_KEY)});if(s==='on')lite=true;else if(s!=='off'){var c=navigator.connection;lite=!!c&&(c.saveData===true||/^(slow-2g|2g|3g)$/.test(c.effectiveType||''))}}catch(e){}if(lite)d.dataset.lite='1';if(new RegExp(${JSON.stringify(SESSION_COOKIE.source)}).test(document.cookie))d.dataset.auth='1'})()`
