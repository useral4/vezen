(() => {
  const excluded = 'script, style, noscript, template, pre, code, kbd, samp, input, textarea, select, svg, math, [contenteditable]';
  const inline = 'a, abbr, b, bdi, bdo, cite, em, i, mark, q, s, small, span, strong, sub, sup, time, u';
  const noBreak = '\u00a0';
  const beforeWord = /(?<![\p{L}\p{N}-])(?:а|без|близ|в|во|вне|вокруг|вместо|внутри|вдоль|вслед|да|для|до|за|и|из|изо|или|иль|к|ко|как|либо|меж|между|на|над|не|ни|но|о|об|обо|около|от|ото|перед|по|под|подо|после|при|про|ради|с|со|среди|у|через) (?=[«„“"(\[]?[\p{L}\p{N}])/giu;
  const numberWithUnit = /(?<=\d) (?=(?:\d{3}(?!\d)|(?:кг|мг|г|мл|л|т|мм|см|м[²³23]?|км|час(?:а|ов)?|мин|сут|руб(?:\.|лей)?|шт\.?|бар|Па|кПа|МПа|кВт|В|кг\/м³|кг\/ч|м³\/ч|%|‰|°[CСF]?|₽)(?![\p{L}\p{N}])))/gu;
  const initials = /(?<![\p{L}\p{N}])([А-ЯЁ]\.) (?=[А-ЯЁ])/gu;
  const abbreviations = /(?<![\p{L}\p{N}])(?:и т\. [дпн]\.|т\. [екдпн]\.|[вВ] т\. ч\.)(?!\p{L})/gu;
  const reference = /(?<![\p{L}\p{N}])(?:№|CAS|ГОСТ|ТУ|[гГ]\.|[уУ]л\.|[дД]\.) (?=\d|[А-ЯЁ])/gu;

  function bindSpaces(text) {
    return text
      .replace(abbreviations, match => match.replaceAll(' ', noBreak))
      .replace(beforeWord, match => match.slice(0, -1) + noBreak)
      .replace(numberWithUnit, noBreak)
      .replace(initials, '$1' + noBreak)
      .replace(reference, match => match.slice(0, -1) + noBreak);
  }

  function format(root) {
    let segments = [];

    function flush() {
      if (!segments.length) return;
      const text = segments.map(node => node.data).join('');
      const formatted = bindSpaces(text);
      if (formatted !== text) {
        let offset = 0;
        // Keep inline links, emphasis and the original text node boundaries.
        for (const node of segments) {
          const end = offset + node.length;
          const value = formatted.slice(offset, end);
          if (value !== node.data) node.data = value;
          offset = end;
        }
      }
      segments = [];
    }

    function visit(element) {
      for (const child of element.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          segments.push(child);
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          const separate = !child.matches(inline);
          if (separate) flush();
          if (!child.matches(excluded)) visit(child);
          if (separate) flush();
        }
      }
    }

    visit(root);
    flush();
  }

  const content = document.body;
  format(content);
  const observer = new MutationObserver(records => {
    const changed = new Set();
    for (const { target } of records) {
      let block = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
      if (!block || !content.contains(block) || block.closest(excluded)) continue;
      while (block.matches(inline)) block = block.parentElement;
      changed.add(block);
    }
    observer.disconnect();
    for (const block of changed) format(block);
    observe();
  });

  function observe() {
    observer.observe(content, { childList: true, characterData: true, subtree: true });
  }

  observe();
})();
