window.NebulaRenderer = (function (utils) {
  function renderStats(container, article) {
    if (!container) return;
    var items = [
      { label: '字数估算', value: utils.formatNumber(article.wordCount) },
      { label: '预计阅读', value: article.readingMinutes + ' 分钟' },
      { label: '图片嵌入', value: article.imageReport.embedded + '/' + article.imageReport.total },
      { label: '来源站点', value: utils.truncate(article.siteName || article.hostname || '-', 18) }
    ];

    container.innerHTML = items.map(function (item) {
      return '<div class="stat-item"><strong>' + utils.escapeHtml(String(item.value)) + '</strong><span>' + utils.escapeHtml(item.label) + '</span></div>';
    }).join('');
  }

  function renderPreview(container, article) {
    if (!container) return;
    var blocksHtml = article.blocks.map(function (block) {
      return blockToPreviewHtml(block);
    }).join('');

    container.classList.remove('empty-state');
    container.innerHTML = [
      '<article class="article-card">',
      '  <span class="article-meta-chip">' + utils.escapeHtml(article.siteName || article.hostname || '网页正文') + '</span>',
      '  <h1 class="article-title">' + utils.escapeHtml(article.title) + '</h1>',
      '  <div class="article-submeta">',
      article.byline ? '<span>作者：' + utils.escapeHtml(article.byline) + '</span>' : '',
      article.url ? '<span>来源：' + utils.escapeHtml(article.url) + '</span>' : '',
      '  </div>',
      article.excerpt ? '<p class="article-excerpt">' + utils.escapeHtml(article.excerpt) + '</p>' : '',
      '  <div class="article-blocks">' + blocksHtml + '</div>',
      '</article>'
    ].join('');
  }

  function blockToPreviewHtml(block) {
    if (!block) return '';
    switch (block.type) {
      case 'heading':
        var level = Math.min(Math.max(block.level || 2, 2), 6);
        return '<h' + level + '>' + utils.escapeHtml(block.text) + '</h' + level + '>';
      case 'paragraph':
        return '<p>' + nl2br(utils.escapeHtml(block.text)) + '</p>';
      case 'quote':
        return '<blockquote>' + nl2br(utils.escapeHtml(block.text)) + '</blockquote>';
      case 'code':
        return '<pre>' + utils.escapeHtml(block.text) + '</pre>';
      case 'list':
        var tag = block.ordered ? 'ol' : 'ul';
        return '<' + tag + '>' + (block.items || []).map(function (item) {
          return '<li>' + nl2br(utils.escapeHtml(item)) + '</li>';
        }).join('') + '</' + tag + '>';
      case 'image':
        return [
          '<figure class="figure-card">',
          block.embeddedSrc || block.src ? '<img src="' + utils.escapeHtml(block.embeddedSrc || block.src) + '" alt="' + utils.escapeHtml(block.alt || '') + '" referrerpolicy="no-referrer" />' : '',
          block.caption ? '<figcaption>' + utils.escapeHtml(block.caption) + '</figcaption>' : '',
          block.embedError ? '<figcaption>提示：该图片无法稳定嵌入 PDF，导出时可能被省略。</figcaption>' : '',
          '</figure>'
        ].join('');
      case 'table':
        return renderTableHtml(block.rows);
      case 'divider':
        return '<hr />';
      default:
        return '';
    }
  }

  function renderTableHtml(rows) {
    if (!rows || !rows.length) return '';
    var head = rows[0] || [];
    var body = rows.slice(1);
    return [
      '<div class="table-card"><table>',
      '  <thead><tr>' + head.map(function (cell) { return '<th>' + utils.escapeHtml(cell) + '</th>'; }).join('') + '</tr></thead>',
      '  <tbody>' + body.map(function (row) {
        return '<tr>' + row.map(function (cell) {
          return '<td>' + nl2br(utils.escapeHtml(cell)) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody>',
      '</table></div>'
    ].join('');
  }

  function renderNotices(container, notices) {
    if (!container) return;
    if (!notices || !notices.length) {
      container.innerHTML = '';
      return;
    }
    container.innerHTML = notices.map(function (notice) {
      var level = notice.level || 'warning';
      return [
        '<div class="notice-item ' + utils.escapeHtml(level) + '">',
        '<strong>' + utils.escapeHtml(notice.title || '提示') + '</strong>',
        '<p>' + utils.escapeHtml(notice.message || '') + '</p>',
        '</div>'
      ].join('');
    }).join('');
  }

  function renderProgressSteps(container, activeIndex) {
    if (!container || !window.NebulaConfig) return;
    container.innerHTML = window.NebulaConfig.PROGRESS_STEPS.map(function (step, index) {
      var className = index <= activeIndex ? 'done' : '';
      return '<span class="' + className + '">' + utils.escapeHtml(step) + '</span>';
    }).join('');
  }

  function nl2br(text) {
    return String(text || '').replace(/\n/g, '<br />');
  }

  return {
    renderStats: renderStats,
    renderPreview: renderPreview,
    renderNotices: renderNotices,
    renderProgressSteps: renderProgressSteps
  };
})(window.NebulaUtils);
