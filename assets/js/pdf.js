window.NebulaPdf = (function (config, utils) {
  var EMBEDDED_PDF_CSS = [
    ':root{--font-stack:Inter,"Segoe UI","PingFang SC","Microsoft YaHei",system-ui,sans-serif;}',
    'body{margin:0;padding:0;background:#ffffff;font-family:var(--font-stack);}',
    '.pdf-page{width:794px;height:1123px;background:#fff;color:#1d2430;position:relative;overflow:hidden;}',
    '.pdf-page::after{content:attr(data-page-index);position:absolute;right:48px;bottom:36px;color:#6e7684;font-size:13px;font-family:var(--font-stack);}',
    '.pdf-page-inner{position:absolute;inset:56px 52px 68px;overflow:hidden;font-family:var(--font-stack);line-height:1.82;}',
    '.pdf-meta{padding:16px 18px;border-radius:18px;background:#f4f7fb;color:#405063;font-size:14px;margin-bottom:18px;}',
    '.pdf-title{margin:0 0 14px;font-size:32px;line-height:1.2;letter-spacing:-0.03em;font-weight:700;}',
    '.pdf-site{display:inline-block;padding:8px 12px;border-radius:999px;background:#eef4fb;color:#4e6075;font-size:13px;margin-bottom:16px;font-family:var(--font-stack);}',
    '.pdf-block{margin:0 0 16px;font-family:var(--font-stack);}',
    '.pdf-block[data-type="heading"]{font-weight:700;line-height:1.34;margin:24px 0 12px;}',
    '.pdf-h2{font-size:24px;}.pdf-h3{font-size:21px;}.pdf-h4{font-size:18px;}.pdf-h5,.pdf-h6{font-size:16px;}',
    '.pdf-p,.pdf-li,.pdf-quote,.pdf-pre,.pdf-table-text{font-size:15px;}',
    '.pdf-quote{padding:14px 16px;border-left:4px solid #cad5e3;background:#f6f8fb;color:#405063;border-radius:0 14px 14px 0;}',
    '.pdf-pre{white-space:pre-wrap;padding:14px 16px;border-radius:14px;background:#101826;color:#f0f5ff;}',
    '.pdf-li{padding-left:22px;position:relative;}.pdf-li::before{content:attr(data-bullet);position:absolute;left:0;top:0;color:#405063;}',
    '.pdf-figure{margin:0 0 16px;padding:10px;border:1px solid #d8e0eb;border-radius:16px;background:#fbfcfe;}',
    '.pdf-figure img{width:100%;max-height:360px;object-fit:contain;border-radius:10px;background:#eef4fb;display:block;}',
    '.pdf-figcaption{margin-top:8px;color:#5f6e80;font-size:13px;line-height:1.65;}',
    '.pdf-divider{height:1px;background:#dde5ef;margin:20px 0;}',
    '.pdf-table-card{border:1px solid #dde5ef;border-radius:14px;overflow:hidden;margin:0 0 16px;}',
    '.pdf-table-card table{width:100%;border-collapse:collapse;font-size:13px;font-family:var(--font-stack);}',
    '.pdf-table-card th,.pdf-table-card td{padding:8px 10px;border-bottom:1px solid #e5ebf3;text-align:left;vertical-align:top;}',
    '.pdf-table-card th{background:#f4f7fb;}',
    '.pdf-note{padding:12px 14px;background:#fff8ec;border:1px solid #f0dbb4;border-radius:14px;color:#755525;font-size:14px;line-height:1.7;}'
  ].join('');

  function createWorkbench() {
    var existing = document.getElementById('pdfWorkbench');
    if (existing) {
      existing.innerHTML = '';
      return existing;
    }
    var workbench = document.createElement('div');
    workbench.id = 'pdfWorkbench';
    workbench.className = 'pdf-workbench';
    document.body.appendChild(workbench);
    return workbench;
  }

  function createPage() {
    var page = document.createElement('section');
    page.className = 'pdf-page';

    var inner = document.createElement('div');
    inner.className = 'pdf-page-inner';
    page.appendChild(inner);
    return { page: page, inner: inner };
  }

  function appendIfFits(inner, element) {
    inner.appendChild(element);
    var fits = inner.scrollHeight <= inner.clientHeight;
    if (!fits) {
      inner.removeChild(element);
    }
    return fits;
  }

  function buildPages(article) {
    var workbench = createWorkbench();
    var pages = [];
    var current = createPage();
    workbench.appendChild(current.page);
    pages.push(current.page);

    appendIfFits(current.inner, renderIntro(article));

    article.blocks.forEach(function (block) {
      current = placeBlock(block, current, pages, workbench);
    });

    pages.forEach(function (page, index) {
      page.setAttribute('data-page-index', (index + 1) + ' / ' + pages.length);
    });

    return { pages: pages, workbench: workbench };
  }

  function placeBlock(block, current, pages, workbench) {
    if (!block) return current;

    if (block.type === 'paragraph') {
      return flowTextBlock(block.text, function (text) {
        return createTextElement('p', 'pdf-block pdf-p', text);
      }, current, pages, workbench);
    }

    if (block.type === 'quote') {
      return flowTextBlock(block.text, function (text) {
        return createTextElement('blockquote', 'pdf-block pdf-quote', text);
      }, current, pages, workbench);
    }

    if (block.type === 'code') {
      return flowTextBlock(block.text, function (text) {
        return createTextElement('pre', 'pdf-block pdf-pre', text, true);
      }, current, pages, workbench);
    }

    if (block.type === 'heading') {
      var level = Math.min(Math.max(block.level || 2, 2), 6);
      var headingEl = createTextElement('div', 'pdf-block pdf-h' + level, block.text);
      headingEl.setAttribute('data-type', 'heading');
      if (!appendIfFits(current.inner, headingEl)) {
        current = addNewPage(pages, workbench);
        appendIfFits(current.inner, headingEl);
      }
      return current;
    }

    if (block.type === 'list') {
      var items = block.items || [];
      items.forEach(function (item, index) {
        current = flowTextBlock(item, function (text) {
          var itemEl = createTextElement('div', 'pdf-block pdf-li', text);
          itemEl.setAttribute('data-bullet', block.ordered ? String(index + 1) + '.' : '•');
          return itemEl;
        }, current, pages, workbench);
      });
      return current;
    }

    if (block.type === 'image') {
      var imgElement = createImageElement(block);
      if (!appendIfFits(current.inner, imgElement)) {
        current = addNewPage(pages, workbench);
        if (!appendIfFits(current.inner, imgElement)) {
          var note = createTextElement('div', 'pdf-block pdf-note', '该图片尺寸过大或无法稳定嵌入，已在 PDF 中省略。');
          appendIfFits(current.inner, note);
        }
      }
      return current;
    }

    if (block.type === 'table') {
      var rows = block.rows || [];
      if (rows.length <= 8) {
        var tableEl = createTableElement(rows);
        if (!appendIfFits(current.inner, tableEl)) {
          current = addNewPage(pages, workbench);
          appendIfFits(current.inner, tableEl);
        }
        return current;
      }

      var header = rows[0];
      var chunk = [header];
      for (var rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
        chunk.push(rows[rowIndex]);
        var candidate = createTableElement(chunk);
        if (!appendIfFits(current.inner, candidate)) {
          chunk.pop();
          if (chunk.length > 1) {
            appendIfFits(current.inner, createTableElement(chunk));
            current = addNewPage(pages, workbench);
            chunk = [header, rows[rowIndex]];
          } else {
            current = addNewPage(pages, workbench);
            appendIfFits(current.inner, candidate);
            chunk = [header];
          }
        }
      }
      if (chunk.length > 1) {
        var tailTable = createTableElement(chunk);
        if (!appendIfFits(current.inner, tailTable)) {
          current = addNewPage(pages, workbench);
          appendIfFits(current.inner, tailTable);
        }
      }
      return current;
    }

    if (block.type === 'divider') {
      var divider = document.createElement('div');
      divider.className = 'pdf-divider';
      if (!appendIfFits(current.inner, divider)) {
        current = addNewPage(pages, workbench);
        appendIfFits(current.inner, divider);
      }
      return current;
    }

    return current;
  }

  function renderIntro(article) {
    var wrapper = document.createElement('div');

    var site = document.createElement('div');
    site.className = 'pdf-site';
    site.textContent = article.siteName || article.hostname || '网页内容';
    wrapper.appendChild(site);

    var title = document.createElement('h1');
    title.className = 'pdf-title';
    title.textContent = article.title || '未命名网页';
    wrapper.appendChild(title);

    var meta = document.createElement('div');
    meta.className = 'pdf-meta';
    meta.innerHTML = [
      '<div><strong>原始链接：</strong>' + utils.escapeHtml(article.url || '-') + '</div>',
      article.byline ? '<div><strong>作者：</strong>' + utils.escapeHtml(article.byline) + '</div>' : '',
      '<div><strong>阅读时长：</strong>' + utils.escapeHtml(String(article.readingMinutes || 1)) + ' 分钟</div>'
    ].join('');
    wrapper.appendChild(meta);

    if (article.excerpt) {
      var excerpt = document.createElement('div');
      excerpt.className = 'pdf-block pdf-quote';
      excerpt.textContent = article.excerpt;
      wrapper.appendChild(excerpt);
    }
    return wrapper;
  }

  function createTextElement(tagName, className, text, preserveWhitespace) {
    var element = document.createElement(tagName);
    element.className = className;
    if (preserveWhitespace) {
      element.textContent = text;
    } else {
      element.innerHTML = utils.escapeHtml(text).replace(/\n/g, '<br />');
    }
    return element;
  }

  function createImageElement(block) {
    if (!(block.embeddedSrc || block.src)) {
      return createTextElement('div', 'pdf-block pdf-note', '该图片未提供可用资源，已跳过。');
    }

    if (!block.embeddedSrc) {
      return createTextElement('div', 'pdf-block pdf-note', '该图片因跨域或源站限制未能嵌入 PDF，已自动跳过。');
    }

    var figure = document.createElement('figure');
    figure.className = 'pdf-figure';

    var img = document.createElement('img');
    img.src = block.embeddedSrc;
    img.alt = block.alt || '';
    figure.appendChild(img);

    if (block.caption) {
      var caption = document.createElement('figcaption');
      caption.className = 'pdf-figcaption';
      caption.textContent = block.caption;
      figure.appendChild(caption);
    }

    return figure;
  }

  function createTableElement(rows) {
    var wrapper = document.createElement('div');
    wrapper.className = 'pdf-table-card';

    var table = document.createElement('table');
    var thead = document.createElement('thead');
    var tbody = document.createElement('tbody');

    if (rows[0]) {
      var headRow = document.createElement('tr');
      rows[0].forEach(function (cell) {
        var th = document.createElement('th');
        th.textContent = cell;
        headRow.appendChild(th);
      });
      thead.appendChild(headRow);
    }

    rows.slice(1).forEach(function (row) {
      var tr = document.createElement('tr');
      row.forEach(function (cell) {
        var td = document.createElement('td');
        td.textContent = cell;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    table.appendChild(thead);
    table.appendChild(tbody);
    wrapper.appendChild(table);
    return wrapper;
  }

  function flowTextBlock(text, factory, current, pages, workbench) {
    var remaining = String(text || '').trim();
    if (!remaining) return current;

    while (remaining) {
      var whole = factory(remaining);
      if (appendIfFits(current.inner, whole)) {
        remaining = '';
        break;
      }

      var chunk = findLargestFittingChunk(remaining, factory, current.inner);
      if (!chunk.head || chunk.head.length < 18) {
        current = addNewPage(pages, workbench);
        continue;
      }

      appendIfFits(current.inner, factory(chunk.head));
      remaining = chunk.tail;
      if (remaining) {
        current = addNewPage(pages, workbench);
      }
    }
    return current;
  }

  function findLargestFittingChunk(text, factory, inner) {
    var input = String(text || '').trim();
    if (!input) return { head: '', tail: '' };

    var low = 20;
    var high = input.length;
    var best = '';

    while (low <= high) {
      var mid = Math.floor((low + high) / 2);
      var split = utils.splitTextAtBoundary(input, mid);
      var candidateText = split.head;
      if (!candidateText) {
        high = mid - 1;
        continue;
      }
      var probe = factory(candidateText);
      inner.appendChild(probe);
      var fits = inner.scrollHeight <= inner.clientHeight;
      inner.removeChild(probe);
      if (fits) {
        best = candidateText;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    if (!best) {
      best = utils.splitTextAtBoundary(input, Math.max(30, Math.floor(input.length * 0.32))).head;
    }

    return {
      head: best,
      tail: input.slice(best.length).trim()
    };
  }

  function addNewPage(pages, workbench) {
    var next = createPage();
    workbench.appendChild(next.page);
    pages.push(next.page);
    return next;
  }

  function elementToImage(pageElement) {
    return new Promise(function (resolve, reject) {
      var svg = [
        '<svg xmlns="http://www.w3.org/2000/svg" width="' + config.PDF_PAGE_WIDTH + '" height="' + config.PDF_PAGE_HEIGHT + '">',
        '<foreignObject width="100%" height="100%">',
        '<div xmlns="http://www.w3.org/1999/xhtml">',
        '<style>' + EMBEDDED_PDF_CSS + '</style>',
        pageElement.outerHTML,
        '</div>',
        '</foreignObject>',
        '</svg>'
      ].join('');

      var blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var image = new Image();
      image.onload = function () {
        try {
          var canvas = document.createElement('canvas');
          canvas.width = config.PDF_PAGE_WIDTH * config.PDF_SCALE;
          canvas.height = config.PDF_PAGE_HEIGHT * config.PDF_SCALE;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(url);
          resolve(canvas.toDataURL('image/png'));
        } catch (error) {
          URL.revokeObjectURL(url);
          reject(error);
        }
      };
      image.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('页面渲染失败。'));
      };
      image.src = url;
    });
  }

  async function exportArticle(article, callbacks) {
    var onProgress = (callbacks && callbacks.onProgress) || function () {};
    var result = buildPages(article);
    var pages = result.pages;

    var pdf = new window.jspdf.jsPDF({
      orientation: 'p',
      unit: 'pt',
      format: 'a4',
      compress: true,
      hotfixes: ['px_scaling']
    });

    for (var index = 0; index < pages.length; index += 1) {
      onProgress(90 + Math.round(((index + 1) / pages.length) * 10), '排版导出');
      if (index > 0) pdf.addPage('a4', 'p');
      var imageData = await elementToImage(pages[index]);
      pdf.addImage(imageData, 'PNG', 0, 0, 595.28, 841.89, undefined, 'FAST');
    }

    var blob = pdf.output('blob');
    return {
      blob: blob,
      pageCount: pages.length,
      cleanup: function () {
        result.workbench.innerHTML = '';
      }
    };
  }

  return {
    exportArticle: exportArticle
  };
})(window.NebulaConfig, window.NebulaUtils);
