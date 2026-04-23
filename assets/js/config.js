window.NebulaConfig = {
  APP_NAME: 'Nebula Web2PDF',
  APP_VERSION: '1.0.0',
  BUILD_DATE: '2026-04-23',
  DEMO_URL: 'https://example.com/',
  FETCH_TIMEOUT_MS: 25000,
  MAX_IMAGE_COUNT: 10,
  MAX_IMAGE_BYTES: 6 * 1024 * 1024,
  PDF_PAGE_WIDTH: 794,
  PDF_PAGE_HEIGHT: 1123,
  PDF_MARGIN_X: 52,
  PDF_MARGIN_TOP: 56,
  PDF_MARGIN_BOTTOM: 68,
  PDF_SCALE: 2,
  NOTICE_LIMIT: 8,
  PROGRESS_STEPS: [
    '校验 URL',
    '抓取网页',
    '正文抽取',
    '内容净化',
    '图片处理',
    '排版导出'
  ]
};
