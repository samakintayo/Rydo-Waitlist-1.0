import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * The page is drawn by JavaScript, so without help the browser only finds the first images after the
 * script has downloaded and run. This adds a tiny script at the top of index.html that starts the
 * above-the-fold image for the page being opened (home: the two hands; /waitlist: the hero photo)
 * straight away, in AVIF at the size the layout will use, alongside the script.
 */
function preloadHeroImages() {
  const HERO = {
    '/': [
      { name: 'hand-left', widths: [640, 1100], sizes: '(max-width: 720px) 70vw, 44vw' },
      { name: 'hand-right', widths: [420, 760], sizes: '(max-width: 720px) 43vw, 27vw' },
    ],
    '/waitlist': [{ name: 'waitlist-hero', widths: [640, 1100], sizes: '46vw', media: '(min-width: 981px)' }],
  };
  return {
    name: 'rydo-preload-hero-images',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const files = Object.keys(ctx.bundle ?? {});
        const find = (name, width) => files.find(f => new RegExp(`^assets/${name}-${width}-[\\w-]+\\.avif$`).test(f));
        const plan = {};
        for (const [path, images] of Object.entries(HERO)) {
          plan[path] = images.map(({ name, widths, sizes, media }) => {
            const srcset = widths.map(w => {
              const file = find(name, w);
              if (!file) throw new Error(`Hero image ${name}-${w}.avif missing from the build`);
              return `/${file} ${w}w`;
            }).join(', ');
            return { srcset, sizes, ...(media ? { media } : {}) };
          });
        }
        const script = `(function(){var p=location.pathname.replace(/\\/+$/,'')||'/',l=${JSON.stringify(plan)}[p];if(!l)return;l.forEach(function(i){var e=document.createElement('link');e.rel='preload';e.as='image';e.type='image/avif';e.setAttribute('imagesrcset',i.srcset);e.setAttribute('imagesizes',i.sizes);if(i.media)e.media=i.media;e.setAttribute('fetchpriority','high');document.head.appendChild(e);});})();`;
        return [{ tag: 'script', children: script, injectTo: 'head-prepend' }];
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), preloadHeroImages()],
  server: { port: 5173, open: true },
});
