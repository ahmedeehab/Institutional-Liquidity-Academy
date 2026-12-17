import { DEFAULT_DISPLAY, THEME_COLORS } from './display';
import { LOCAL_KEYS } from '../storage-keys';

/**
 * Inline script for <head>: applies the stored theme, motion and sidebar preferences before the
 * first paint. It must stay tiny, dependency-free and impossible to throw.
 */
export const THEME_SCRIPT = `(function(){try{var d=${JSON.stringify(DEFAULT_DISPLAY)};var c=${JSON.stringify(
  THEME_COLORS,
)};var s={};try{s=JSON.parse(localStorage.getItem(${JSON.stringify(
  LOCAL_KEYS.displayMirror,
)})||'{}')||{}}catch(e){}var t=s.theme==='light'||s.theme==='dark'||s.theme==='system'?s.theme:d.theme;if(t==='system'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}var r=document.documentElement;r.classList.toggle('dark',t==='dark');r.classList.toggle('light',t==='light');r.style.colorScheme=t;r.dataset.theme=t;r.dataset.motion=s.motion==='reduce'||s.motion==='full'?s.motion:'system';r.dataset.sidebar=s.sidebar==='collapsed'?'collapsed':'expanded';var m=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<m.length;i++){m[i].setAttribute('content',c[t])}}catch(e){}})();`;
