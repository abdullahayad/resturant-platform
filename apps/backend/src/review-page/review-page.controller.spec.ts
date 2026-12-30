import { appLinks, ReviewPageController } from './review-page.controller';

describe('review page app links', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  it('opens the customer app on the star rating for this place', () => {
    expect(appLinks('abc-1').deepLink).toBe('ligeta://restaurant/abc-1?rate=1');
    expect(appLinks('abc-1').package).toBe('com.ligeta.app');
  });

  it('has no store links until they are set on the server', () => {
    delete process.env.CUSTOMER_APP_ANDROID_URL;
    delete process.env.CUSTOMER_APP_IOS_URL;
    expect(appLinks('x')).toMatchObject({ android: '', ios: '' });
  });

  it('puts the links in the page, safely escaped', () => {
    process.env.CUSTOMER_APP_ANDROID_URL = 'https://play.google.com/store/apps/details?id=com.ligeta.app';
    const html = new ReviewPageController().reviewPage('abc-1', { locals: { cspNonce: 'n' } } as never);
    expect(html).toContain('ligeta://restaurant/abc-1?rate=1');
    expect(html).toContain('play.google.com/store/apps/details?id=com.ligeta.app');
    expect(html).toContain('id="appBox"');
    expect(html).not.toContain('${');
  });
});
