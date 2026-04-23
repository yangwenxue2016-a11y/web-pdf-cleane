window.NebulaExtractor = (function (config, utils) {
  var BLOCK_TAGS = new Set([
    'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE', 'FIGURE', 'IMG', 'TABLE', 'HR'
  ]);

  var NOISE_SELECTORS = [
    'script', 'style', 'noscript', 'template', 'iframe', 'canvas', 'svg', 'form', 'button',
    'input', 'select', 'textarea', 'nav', 'footer', 'aside', 'header', '[role="navigation"]',
    '[role="banner"]', '[role="dialog"]', '[role="alert"]', '.ads', '.ad', '.advertisement',
    '.comments', '#comments', '.sidebar', '.nav', '.navbar', '.footer', '.cookie', '.share', '.social', '.popup'
  ];

  function fetchHtml(url) {
    var controller = new AbortController();
    var timeout = setTimeout(function () {
      controller.abort();
    }, config.FETCH_TIMEOUT_MS);

    return fetch(url, {
      method: 'GET',
      mode: 'cors',
      redirect: 'follow',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    }).then(function (response) {
      clearTimeout(timeout);
      if (!response.ok) {
        throw new Error('网页抓取失败，状态码：' + response.status + '。');
      }
      var contentType = response.headers.get('content-type') || '';
      if (contentType && !/text\/html|application\/xhtml\+xml/i.test(contentType)) {
        throw new Error('目标地址返回的不是标准 HTML 网页内容。');
      }
      return response.text();
    }).catch(function (error) {
      clearTimeout(timeout);
      if (error && error.name === 'AbortError') {
        throw new Error('网页抓取超时，请稍后重试。');
      }
      if (error instanceof TypeError) {
        throw new Error('浏览器无法直接抓取该网址。常见原因是目标站点开启了跨域限制（CORS）或防抓取策略。');
      }
      throw error;
    });
  }

  function parseDocument(html, url) {
    var parser = new DOMParser();
    var doc = parser.parseFromString(html, 'text/html');
    if (!doc.head) {
      var head = doc.createElement('head');
      doc.documentElement.insertBefore(head, doc.body || null);
    }
    var base = doc.querySelector('base');
    if (!base) {
      base = doc.createElement('base');
      doc.head.insertBefore(base, doc.head.firstChild || null);
    }
    base.setAttribute('href', url);

    removeNoise(doc);
    absolutizeUrls(doc, url);
    return doc;
  }

  function removeNoise(doc) {
    NOISE_SELECTORS.forEach(function (selector) {
      doc.querySelectorAll(selector).forEach(function (node) {
        if (node && node.parentNode) {
          node.parentNode.removeChild(node);
        }
      });
    });
  }

  function absolutizeUrls(root, baseUrl) {
    var attrList = ['href', 'src', 'poster'];
    attrList.forEach(function (attr) {
      root.querySelectorAll('[' + attr + ']').forEach(function (node) {
        var value = node.getAttribute(attr);
        if (!value) return;
        try {
          node.setAttribute(attr, new URL(value, baseUrl).toString());
        } catch (error) {
          // ignore invalid URL
        }
      });
    });

    root.querySelectorAll('[srcset]').forEach(function (node) {
      var value = node.getAttribute('srcset');
      if (!value) return;
      var normalized = value.split(',').map(function (item) {
        var parts = item.trim().split(/\s+/);
        if (!parts[0]) return '';
        try {
          parts[0] = new URL(parts[0], baseUrl).toString();
        } catch (error) {
          return item;
        }
        return parts.join(' ');
      }).filter(Boolean).join(', ');
      node.setAttribute('srcset', normalized);
    });
  }

  function fallbackExtract(doc) {
    var root = doc.querySelector('main, article, [role="main"], .content, .article, .post, .entry') || doc.body;
    return {
      title: utils.safeText(doc.title) || '未命名网页',
      byline: '',
      siteName: new URL(doc.baseURI || location.href).hostname,
      excerpt: '',
      content: root ? root.innerHTML : '',
      textContent: root ? utils.safeText(root.textContent) : ''
    };
  }

  function extractArticle(doc, originalUrl) {
    var parsed;
    try {
      parsed = new Readability(doc.cloneNode(true), {
        keepClasses: false,
        charThreshold: 120,
        disableJSONLD: false
      }).parse();
    } catch (error) {
      parsed = null;
    }

    if (!parsed || !parsed.content) {
      parsed = fallbackExtract(doc);
    }

    var safeHtml = sanitizeHtml(parsed.content || '');
    var fragment = document.createElement('div');
    fragment.innerHTML = safeHtml;
    stripJunk(fragment);

    var textContent = utils.safeText(fragment.textContent || parsed.textContent || '');
    var siteName = parsed.siteName || safeHostname(originalUrl);

    return {
      title: utils.safeText(parsed.title) || siteName || '未命名网页',
      byline: utils.safeText(parsed.byline),
      siteName: utils.safeText(siteName),
      excerpt: utils.safeText(parsed.excerpt),
      contentHtml: fragment.innerHTML,
      textContent: textContent,
      blocks: fragmentToBlocks(fragment)
    };
  }

  function sanitizeHtml(html) {
    return DOMPurify.sanitize(html, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form', 'input', 'button'],
      FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover', 'srcdoc'],
      ALLOW_DATA_ATTR: false
    });
  }

  function stripJunk(fragment) {
    fragment.querySelectorAll('*').forEach(function (node) {
      if (node.matches && node.matches('button, form, nav, aside, footer, header')) {
        node.remove();
        return;
      }
      var text = utils.safeText(node.textContent || '');
      if (node.tagName === 'A' && /^javascript:/i.test(node.getAttribute('href') || '')) {
        node.removeAttribute('href');
      }
      if (node.tagName === 'IMG') {
        var src = node.getAttribute('src') || '';
        if (!src || /^data:image\/svg\+xml/i.test(src)) {
          node.remove();
        }
      }
      if (!text && !node.querySelector('img, table, hr') && /^(DIV|SECTION|SPAN)$/.test(node.tagName)) {
        node.remove();
      }
    });
  }

  function fragmentToBlocks(fragment) {
    var blocks = [];
    Array.from(fragment.childNodes).forEach(function (node) {
      blocks = blocks.concat(nodeToBlocks(node));
    });
    return mergeTinyParagraphs(blocks);
  }

  function nodeToBlocks(node) {
    if (!node) return [];
    if (node.nodeType === Node.TEXT_NODE) {
      var text = utils.safeText(node.textContent);
      return text ? [{ type: 'paragraph', text: text }] : [];
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return [];

    var tag = node.tagName;
    if (/H[1-6]/.test(tag)) {
      return [{ type: 'heading', level: parseInt(tag.slice(1), 10), text: utils.safeText(node.textContent) }];
    }
    if (tag === 'P') {
      var paragraphText = extractTextWithBreaks(node);
      if (!paragraphText) {
        var imageInParagraph = node.querySelector('img');
        if (imageInParagraph) {
          return imageNodeToBlock(imageInParagraph, node.querySelector('figcaption')) ? [imageNodeToBlock(imageInParagraph, node.querySelector('figcaption'))] : [];
        }
        return [];
      }
      return [{ type: 'paragraph', text: paragraphText }];
    }
    if (tag === 'BLOCKQUOTE') {
      return [{ type: 'quote', text: extractTextWithBreaks(node) }];
    }
    if (tag === 'PRE' || tag === 'CODE') {
      return [{ type: 'code', text: node.textContent || '' }];
    }
    if (tag === 'UL' || tag === 'OL') {
      return [{
        type: 'list',
        ordered: tag === 'OL',
        items: Array.from(node.children)
          .filter(function (item) { return item.tagName === 'LI'; })
          .map(function (item) { return extractTextWithBreaks(item); })
          .filter(Boolean)
      }];
    }
    if (tag === 'LI') {
      var liText = extractTextWithBreaks(node);
      return liText ? [{ type: 'list', ordered: false, items: [liText] }] : [];
    }
    if (tag === 'FIGURE') {
      var img = node.querySelector('img');
      if (img) {
        var figureBlock = imageNodeToBlock(img, node.querySelector('figcaption'));
        return figureBlock ? [figureBlock] : [];
      }
      return recurseChildren(node);
    }
    if (tag === 'IMG') {
      var imageBlock = imageNodeToBlock(node);
      return imageBlock ? [imageBlock] : [];
    }
    if (tag === 'TABLE') {
      var tableBlock = tableNodeToBlock(node);
      return tableBlock ? [tableBlock] : [];
    }
    if (tag === 'HR') {
      return [{ type: 'divider' }];
    }
    if (tag === 'BR') {
      return [];
    }

    if (BLOCK_TAGS.has(tag)) {
      return recurseChildren(node);
    }

    if (hasBlockChildren(node)) {
      return recurseChildren(node);
    }

    var text = extractTextWithBreaks(node);
    return text ? [{ type: 'paragraph', text: text }] : [];
  }

  function recurseChildren(node) {
    var blocks = [];
    Array.from(node.childNodes).forEach(function (child) {
      blocks = blocks.concat(nodeToBlocks(child));
    });
    return blocks;
  }

  function hasBlockChildren(node) {
    return Array.from(node.children || []).some(function (child) {
      return BLOCK_TAGS.has(child.tagName) || /^(DIV|SECTION|ARTICLE|MAIN)$/.test(child.tagName);
    });
  }

  function imageNodeToBlock(imgNode, captionNode) {
    var src = imgNode.getAttribute('src') || imgNode.getAttribute('data-src') || '';
    if (!src) return null;
    var caption = captionNode ? extractTextWithBreaks(captionNode) : utils.safeText(imgNode.getAttribute('alt'));
    return {
      type: 'image',
      src: src,
      alt: utils.safeText(imgNode.getAttribute('alt')),
      caption: caption,
      embeddedSrc: ''
    };
  }

  function tableNodeToBlock(tableNode) {
    var rows = Array.from(tableNode.querySelectorAll('tr')).slice(0, 20).map(function (row) {
      return Array.from(row.children).slice(0, 8).map(function (cell) {
        return extractTextWithBreaks(cell);
      }).filter(Boolean);
    }).filter(function (row) {
      return row.length > 0;
    });

    if (!rows.length) return null;

    return {
      type: 'table',
      rows: rows
    };
  }

  function extractTextWithBreaks(node) {
    if (!node) return '';
    var clone = node.cloneNode(true);
    clone.querySelectorAll('br').forEach(function (br) {
      br.replaceWith('\n');
    });
    return utils.safeText(clone.textContent || '');
  }

  function mergeTinyParagraphs(blocks) {
    var merged = [];
    blocks.forEach(function (block) {
      var last = merged[merged.length - 1];
      if (
        last &&
        block.type === 'paragraph' &&
        last.type === 'paragraph' &&
        last.text.length < 60 &&
        block.text.length < 80
      ) {
        last.text = utils.safeText(last.text + ' ' + block.text);
      } else {
        merged.push(block);
      }
    });
    return merged.filter(function (block) {
      if (block.type === 'paragraph' || block.type === 'quote' || block.type === 'code' || block.type === 'heading') {
        return utils.safeText(block.text).length > 0;
      }
      if (block.type === 'list') {
        return block.items && block.items.length;
      }
      if (block.type === 'table') {
        return block.rows && block.rows.length;
      }
      return true;
    });
  }

  function safeHostname(url) {
    try {
      return new URL(url).hostname;
    } catch (error) {
      return '';
    }
  }

  async function hydrateImages(blocks, notices, onProgress) {
    var imageBlocks = blocks.filter(function (block) {
      return block.type === 'image' && block.src;
    }).slice(0, config.MAX_IMAGE_COUNT);

    var embedded = 0;
    for (var index = 0; index < imageBlocks.length; index += 1) {
      var block = imageBlocks[index];
      if (onProgress) {
        onProgress(index, imageBlocks.length);
      }
      try {
        var response = await fetch(block.src, {
          method: 'GET',
          mode: 'cors',
          referrerPolicy: 'no-referrer'
        });
        if (!response.ok) {
          throw new Error('图片抓取失败');
        }
        var blob = await response.blob();
        if (!/^image\//i.test(blob.type || '')) {
          throw new Error('非图片资源');
        }
        if (blob.size > config.MAX_IMAGE_BYTES) {
          throw new Error('图片体积过大');
        }
        block.embeddedSrc = await utils.toDataUrl(blob);
        embedded += 1;
      } catch (error) {
        block.embedError = error.message || '图片未嵌入';
      }
    }

    var skipped = imageBlocks.length - embedded;
    if (skipped > 0) {
      notices.push({
        level: 'warning',
        title: '部分图片未嵌入 PDF',
        message: '有 ' + skipped + ' 张图片因跨域限制、体积过大或源站策略未能嵌入到 PDF 中，正文文字导出不受影响。'
      });
    }

    return {
      total: imageBlocks.length,
      embedded: embedded,
      skipped: skipped
    };
  }

  async function process(url, callbacks) {
    var onProgress = (callbacks && callbacks.onProgress) || function () {};
    var notices = [];

    onProgress(8, '校验 URL');
    var normalizedUrl = utils.normalizeUrl(url);

    onProgress(22, '抓取网页');
    var html = await fetchHtml(normalizedUrl);

    onProgress(40, '正文抽取');
    var doc = parseDocument(html, normalizedUrl);
    var article = extractArticle(doc, normalizedUrl);

    if (!article.textContent || article.textContent.length < 120) {
      notices.push({
        level: 'warning',
        title: '正文内容较短',
        message: '该页面可提取的正文较少，可能是首页、导航页、登录页，或目标站点对纯前端抓取有限制。'
      });
    }

    onProgress(58, '内容净化');
    article.blocks = article.blocks.slice(0, 400);

    onProgress(72, '图片处理');
    var imageReport = await hydrateImages(article.blocks, notices, function (index, total) {
      var percent = total ? 72 + Math.round(((index + 1) / total) * 12) : 84;
      onProgress(percent, '图片处理');
    });

    onProgress(88, '准备导出');
    article.url = normalizedUrl;
    article.hostname = safeHostname(normalizedUrl);
    article.wordCount = utils.countWords(article.textContent);
    article.readingMinutes = utils.estimateReadingMinutes(article.textContent);
    article.imageReport = imageReport;
    article.notices = notices;

    return article;
  }

  return {
    process: process
  };
})(window.NebulaConfig, window.NebulaUtils);
