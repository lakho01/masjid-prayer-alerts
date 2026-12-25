// Opens a PDF in the browser and hands its text, with positions, to parse.js.
(function (root) {
  root.readPdf = async function (data, lib) {
    const doc = await lib.getDocument({ data, isEvalSupported: false, useSystemFonts: true }).promise, pages = [];
    for (let n = 1; n <= Math.min(doc.numPages, 14); n++) {
      const page = await doc.getPage(n), vp = page.getViewport({ scale: 1 }), items = [];
      // page.getTextContent() loops over a stream in a way Safari and older Chrome can't, so read it piece by piece.
      const reader = page.streamTextContent().getReader();
      for (let r; !(r = await reader.read()).done;) items.push(...r.value.items);
      pages.push(items.filter(i => i.str).map(i => {
        const t = lib.Util.transform(vp.transform, i.transform), up = Math.abs(t[1]) > Math.abs(t[0]), h = Math.hypot(t[2], t[3]) || 8;
        return up ? { s: i.str, x: t[4] - h, y: t[5], w: h, h } : { s: i.str, x: t[4], y: t[5], w: i.width, h };
      }));
    }
    return pages;
  };
})(typeof self !== 'undefined' ? self : globalThis);
