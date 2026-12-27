/* Prepare metadata with: node deal-price-changes.js previous.json next.json > prepared.json */
(function () {
  "use strict";

  function agreedPrice(value) {
    if (typeof value === "string") {
      const text = value.trim();
      if (!/^(?:[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)\s*원?$/.test(text)) return null;
      value = Number(text.replace(/[,\s원]/g, ""));
    }
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }

  function isPriceDown(item) {
    const change = item?.price_down;
    return Number.isSafeInteger(change?.from)
      && Number.isSafeInteger(change.to)
      && change.to > 0 && change.from > change.to
      && change.to === agreedPrice(item.price);
  }

  function offerKey(item) {
    const id = item.id ?? item.slug ?? item.key;
    const identity = id == null ? item.url : String(id).trim();
    if (!identity || !item.platform || !item.title) return null;
    return JSON.stringify([identity, item.platform, item.title]);
  }

  function active(item, now) {
    if (!item.ends_at) return true;
    let end = String(item.ends_at).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(end)) end += "T23:59:59+09:00";
    else if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(end)) {
      end = end.replace(" ", "T") + "+09:00";
    }
    return Date.parse(end) > now;
  }

  function annotateSnapshot(previous, next, now = Date.now()) {
    const offers = new Map();
    for (const item of previous.items) {
      const key = offerKey(item);
      if (key && active(item, now)) offers.set(key, offers.has(key) ? null : item);
    }
    return {
      ...next,
      items: next.items.map(({ price_down, ...item }) => {
        const prior = offers.get(offerKey(item));
        if (!prior || !active(item, now)) return item;
        const from = agreedPrice(prior.price);
        const to = agreedPrice(item.price);
        if (from === null || to === null) return item;
        if (to < from) return { ...item, price_down: { from, to } };
        if (to === from && isPriceDown(prior)) return { ...item, price_down: prior.price_down };
        return item;
      }),
    };
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { isPriceDown, annotateSnapshot };
    if (require.main === module) {
      const [, , previousFile, nextFile] = process.argv;
      if (!previousFile || !nextFile) {
        console.error("Usage: node deal-price-changes.js previous.json next.json > prepared.json");
        process.exitCode = 1;
        return;
      }
      const { readFileSync } = require("node:fs");
      const readSnapshot = (path) => JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
      console.log(JSON.stringify(annotateSnapshot(readSnapshot(previousFile), readSnapshot(nextFile))));
    }
  } else {
    window.dealPriceChanges = { isPriceDown };
  }
}());
