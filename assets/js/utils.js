window.NebulaUtils = (function () {
  function normalizeUrl(input) {
    var value = (input || '').trim();
    if (!value) {
      throw new Error('请输入网页 URL。');
    }
    if (!/^https?:\/\//i.test(value)) {
      value = 'https://' + value;
    }
    var url = new URL(value);
    if (!/^https?:$/.test(url.protocol)) {
      throw new Error('仅支持 http 或 https 协议的网页地址。');
    }
    return url.toString();
  }

  function safeText(value) {
    return (value || '').replace(/\s+/g, ' ').trim();
  }

  function formatNumber(num) {
    return new Intl.NumberFormat('zh-CN').format(num || 0);
  }

  function clamp(num, min, max) {
    return Math.min(Math.max(num, min), max);
  }

  function countWords(text) {
    var cleaned = safeText(text);
    if (!cleaned) return 0;
    var cjkMatches = cleaned.match(/[\u4e00-\u9fff]/g) || [];
    var latinMatches = cleaned.match(/[A-Za-z0-9_]+/g) || [];
    return cjkMatches.length + latinMatches.length;
  }

  function estimateReadingMinutes(text) {
    var words = countWords(text);
    return Math.max(1, Math.ceil(words / 320));
  }

  function truncate(text, limit) {
    var input = safeText(text);
    if (input.length <= limit) return input;
    return input.slice(0, Math.max(0, limit - 1)).trim() + '…';
  }

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function bytesToSize(bytes) {
    if (!bytes && bytes !== 0) return '-';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function toDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error('文件读取失败。')); };
      reader.readAsDataURL(blob);
    });
  }

  function splitTextAtBoundary(text, maxChars) {
    var input = String(text || '');
    if (input.length <= maxChars) {
      return { head: input, tail: '' };
    }
    var boundary = maxChars;
    var candidates = [
      input.lastIndexOf('。', maxChars),
      input.lastIndexOf('！', maxChars),
      input.lastIndexOf('？', maxChars),
      input.lastIndexOf('.', maxChars),
      input.lastIndexOf(';', maxChars),
      input.lastIndexOf('；', maxChars),
      input.lastIndexOf('，', maxChars),
      input.lastIndexOf(',', maxChars),
      input.lastIndexOf(' ', maxChars),
      input.lastIndexOf('\n', maxChars)
    ].filter(function (value) {
      return value > Math.max(40, Math.floor(maxChars * 0.55));
    });
    if (candidates.length) {
      boundary = Math.max.apply(Math, candidates) + 1;
    }
    return {
      head: input.slice(0, boundary).trim(),
      tail: input.slice(boundary).trim()
    };
  }

  function debounce(fn, delay) {
    var timer = null;
    return function () {
      var args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function () {
        fn.apply(null, args);
      }, delay);
    };
  }

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function ensureArray(input) {
    return Array.isArray(input) ? input : [];
  }

  function uniqueStrings(items) {
    return Array.from(new Set((items || []).filter(Boolean)));
  }

  return {
    normalizeUrl: normalizeUrl,
    safeText: safeText,
    formatNumber: formatNumber,
    clamp: clamp,
    countWords: countWords,
    estimateReadingMinutes: estimateReadingMinutes,
    truncate: truncate,
    escapeHtml: escapeHtml,
    bytesToSize: bytesToSize,
    toDataUrl: toDataUrl,
    splitTextAtBoundary: splitTextAtBoundary,
    debounce: debounce,
    sleep: sleep,
    ensureArray: ensureArray,
    uniqueStrings: uniqueStrings
  };
})();
