window.NebulaApp = (function (config, extractor, renderer, pdfEngine, utils) {
  var state = {
    article: null,
    pdfBlob: null,
    pdfUrl: '',
    busy: false
  };

  var els = {};

  function init() {
    cacheDom();
    bindEvents();
    els.buildStamp.textContent = config.APP_NAME + ' · v' + config.APP_VERSION + ' · ' + config.BUILD_DATE;
    renderer.renderProgressSteps(els.progressSteps, -1);
  }

  function cacheDom() {
    els.urlInput = document.getElementById('urlInput');
    els.convertBtn = document.getElementById('convertBtn');
    els.useDemoBtn = document.getElementById('useDemoBtn');
    els.downloadBtn = document.getElementById('downloadBtn');
    els.previewPdfBtn = document.getElementById('previewPdfBtn');
    els.progressCard = document.getElementById('progressCard');
    els.progressLabel = document.getElementById('progressLabel');
    els.progressPercent = document.getElementById('progressPercent');
    els.progressBar = document.getElementById('progressBar');
    els.progressSteps = document.getElementById('progressSteps');
    els.noticeList = document.getElementById('noticeList');
    els.statsGrid = document.getElementById('statsGrid');
    els.articlePreview = document.getElementById('articlePreview');
    els.pdfFrame = document.getElementById('pdfFrame');
    els.pdfPlaceholder = document.getElementById('pdfPlaceholder');
    els.buildStamp = document.getElementById('buildStamp');
  }

  function bindEvents() {
    els.convertBtn.addEventListener('click', handleConvert);
    els.useDemoBtn.addEventListener('click', function () {
      els.urlInput.value = config.DEMO_URL;
      els.urlInput.focus();
    });
    els.downloadBtn.addEventListener('click', downloadPdf);
    els.previewPdfBtn.addEventListener('click', previewPdf);
    els.urlInput.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') {
        event.preventDefault();
        handleConvert();
      }
    });
  }

  async function handleConvert() {
    if (state.busy) return;
    state.busy = true;
    setBusy(true);
    resetNotices();
    setProgress(4, '准备启动', 0);

    try {
      var article = await extractor.process(els.urlInput.value, {
        onProgress: function (percent, label) {
          var stepIndex = resolveStepIndex(percent);
          setProgress(percent, label, stepIndex);
        }
      });

      renderer.renderStats(els.statsGrid, article);
      renderer.renderPreview(els.articlePreview, article);

      if (!article.notices.length) {
        article.notices.push({
          level: 'success',
          title: '正文提取成功',
          message: '已完成正文净化和版式整理，正在准备 PDF 导出结果。'
        });
      }
      renderer.renderNotices(els.noticeList, article.notices.slice(0, config.NOTICE_LIMIT));

      var exportResult = await pdfEngine.exportArticle(article, {
        onProgress: function (percent, label) {
          setProgress(percent, label, 5);
        }
      });

      replacePdfBlob(exportResult.blob);
      if (typeof exportResult.cleanup === 'function') {
        exportResult.cleanup();
      }

      state.article = article;
      article.pageCount = exportResult.pageCount;
      state.article.notices.unshift({
        level: 'success',
        title: 'PDF 导出完成',
        message: '已生成 ' + exportResult.pageCount + ' 页 PDF，可直接预览或下载到本地。'
      });
      renderer.renderNotices(els.noticeList, state.article.notices.slice(0, config.NOTICE_LIMIT));
      renderer.renderStats(els.statsGrid, state.article);
      setProgress(100, '完成', 5);
      updateActionButtons(true);
      previewPdf();
    } catch (error) {
      clearPdfPreview();
      renderer.renderNotices(els.noticeList, [{
        level: 'error',
        title: '转换失败',
        message: error && error.message ? error.message : '发生未知错误，请稍后重试。'
      }]);
      updateActionButtons(false);
      setProgress(100, '处理终止', 0);
    } finally {
      state.busy = false;
      setBusy(false);
    }
  }

  function resolveStepIndex(percent) {
    if (percent < 15) return 0;
    if (percent < 35) return 1;
    if (percent < 52) return 2;
    if (percent < 70) return 3;
    if (percent < 88) return 4;
    return 5;
  }

  function setProgress(percent, label, stepIndex) {
    els.progressCard.hidden = false;
    els.progressBar.style.width = utils.clamp(percent, 0, 100) + '%';
    els.progressLabel.textContent = label || '处理中';
    els.progressPercent.textContent = utils.clamp(percent, 0, 100) + '%';
    renderer.renderProgressSteps(els.progressSteps, stepIndex);
  }

  function setBusy(busy) {
    els.convertBtn.disabled = busy;
    els.useDemoBtn.disabled = busy;
    els.urlInput.disabled = busy;
    if (busy) {
      els.convertBtn.textContent = '转换中…';
    } else {
      els.convertBtn.textContent = '转换为 PDF';
    }
  }

  function resetNotices() {
    renderer.renderNotices(els.noticeList, []);
  }

  function updateActionButtons(enabled) {
    els.downloadBtn.disabled = !enabled;
    els.previewPdfBtn.disabled = !enabled;
  }

  function replacePdfBlob(blob) {
    if (state.pdfUrl) {
      URL.revokeObjectURL(state.pdfUrl);
      state.pdfUrl = '';
    }
    state.pdfBlob = blob;
    state.pdfUrl = URL.createObjectURL(blob);
    els.pdfFrame.src = state.pdfUrl;
    els.pdfPlaceholder.classList.add('hidden');
  }

  function clearPdfPreview() {
    if (state.pdfUrl) {
      URL.revokeObjectURL(state.pdfUrl);
      state.pdfUrl = '';
    }
    state.pdfBlob = null;
    els.pdfFrame.removeAttribute('src');
    els.pdfPlaceholder.classList.remove('hidden');
  }

  function downloadPdf() {
    if (!state.pdfBlob || !state.pdfUrl) return;
    var titlePart = state.article && state.article.title ? state.article.title.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) : 'webpage';
    var link = document.createElement('a');
    link.href = state.pdfUrl;
    link.download = titlePart + '.pdf';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function previewPdf() {
    if (!state.pdfUrl) return;
    els.pdfFrame.src = state.pdfUrl;
    els.pdfPlaceholder.classList.add('hidden');
    els.pdfFrame.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    init: init
  };
})(window.NebulaConfig, window.NebulaExtractor, window.NebulaRenderer, window.NebulaPdf, window.NebulaUtils);
