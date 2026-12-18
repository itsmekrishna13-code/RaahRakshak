import { expect, test, type Page } from '@playwright/test';

const ROUTES = [
  { path: '/', title: 'Command Dashboard' },
  { path: '/studio', title: 'AI Detection Studio' },
  { path: '/live', title: 'Live Investigation' },
  { path: '/360', title: '360° Road View' },
  { path: '/map', title: 'Infrastructure Map' },
  { path: '/decisions', title: 'AI Decision Making' },
  { path: '/analytics', title: 'Analytics & Insights' },
  { path: '/reports', title: 'Inspection Reports' },
  { path: '/settings', title: 'Settings' },
  { path: '/help', title: 'About RAAHRAKSHAK' },
];

async function signInViaIntroPage(page: Page) {
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: /Automated Road & Highway Intelligence/i })).toBeVisible();
  await page.getByRole('button', { name: /Get Started/i }).click();
  await expect(page.locator('h1')).toContainText('Command Dashboard');
}

test.describe('RAAHRAKSHAK UI & Functional Verification', () => {
  test('first page displays aerial highway video with login and signs in/out cleanly', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    const failedApiRequests: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('response', (resp) => {
      if (
        (resp.url().includes('/api/') || resp.url().includes('/videos/')) &&
        resp.status() >= 400
      ) {
        failedApiRequests.push(`${resp.status()} ${resp.url()}`);
      }
    });

    // Desktop check of Intro + Full-Screen Background Video + Glass Login
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });
    const introVideo = page.locator('video[src="/videos/intro-highway.mp4"]');
    await expect(introVideo).toBeVisible();
    await expect(page.locator('header')).toHaveCount(0);
    const videoBox = await introVideo.boundingBox();
    expect(videoBox?.width ?? 0).toBeGreaterThanOrEqual(1440);
    expect(videoBox?.height ?? 0).toBeGreaterThanOrEqual(900);

    const glassCard = page.getByTestId('glass-login-card');
    await expect(glassCard).toBeVisible();
    const backdrop = await glassCard.evaluate((el) => getComputedStyle(el).backdropFilter);
    expect(backdrop).toContain('blur');
    const tagline = page.getByText(
      'Har raah ho safe, har safar ho aasan — Raah Rakshak hai smart safety ki nayi pehchan'
    );
    await expect(tagline).toBeVisible();
    const h1Font = await page.locator('h1').evaluate((el) => getComputedStyle(el).fontFamily);
    expect(h1Font).toContain('EB Garamond');
    const bodyFont = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    expect(bodyFont).toContain('Inter');
    const loginLogos = page.locator('img[src="/logo-raahrakshak.jpeg"]');
    await expect(loginLogos).toHaveCount(2);
    expect(await loginLogos.first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(page.getByRole('heading', { name: 'Sign in to get started' })).toBeVisible();

    const deskOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(deskOverflow, 'Horizontal overflow on desktop intro page').toBe(false);

    // Mobile check of Intro + Login
    await page.setViewportSize({ width: 375, height: 812 });
    const mobOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mobOverflow, 'Horizontal overflow on mobile intro page').toBe(false);

    // Sign in with Get Started -> Command Dashboard
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: /Get Started/i }).click();
    await expect(page.locator('h1')).toContainText('Command Dashboard');

    // Verify top-left dashboard logo & bottom-left Log Out button
    const sidebarLogo = page.locator('aside img[src="/logo-raahrakshak.jpeg"]');
    await expect(sidebarLogo).toBeVisible();
    expect(await sidebarLogo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

    await page.getByTestId('sidebar-logout-btn').click();
    await expect(page.getByRole('heading', { name: 'Sign in to get started' })).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedApiRequests).toEqual([]);
  });

  test('all 9 authenticated routes render cleanly without console errors, failed API calls, or horizontal overflow (desktop & mobile)', async ({
    page,
  }) => {
    test.setTimeout(90000);
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    const failedApiRequests: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('response', (resp) => {
      if (resp.url().includes('/api/') && resp.status() >= 400) {
        failedApiRequests.push(`${resp.status()} ${resp.url()}`);
      }
    });

    await signInViaIntroPage(page);

    // Desktop viewport (1440x900)
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const r of ROUTES) {
      await page.goto(r.path, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1')).toContainText(r.title);
      await expect(page.locator('header a[href="/settings"]')).toHaveCount(0);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `Horizontal overflow detected on desktop ${r.path}`).toBe(false);
    }

    // Mobile viewport (375x812)
    await page.setViewportSize({ width: 375, height: 812 });
    for (const r of ROUTES) {
      await page.goto(r.path, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1')).toContainText(r.title);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `Horizontal overflow detected on mobile ${r.path}`).toBe(false);
    }

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join(' | ')}`).toEqual([]);
    expect(consoleErrors, `Console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
    expect(failedApiRequests, `Failed API calls: ${failedApiRequests.join(' | ')}`).toEqual([]);
  });

  test('Command Dashboard displays KPIs, map, alerts, and charts', async ({ page }) => {
    await signInViaIntroPage(page);
    await expect(page.getByText('Roads Inspected')).toBeVisible();
    await expect(page.getByText('Damages Detected')).toBeVisible();
    await expect(page.getByText('Critical Issues')).toBeVisible();
    await expect(page.getByText('Pending Inspections')).toBeVisible();
    await expect(page.locator('.leaflet-container')).toBeVisible();
    await expect(page.getByText('Critical & High Alerts')).toBeVisible();
    await expect(page.getByText('Damage Category Distribution')).toBeVisible();
    await expect(page.getByText('Severity Distribution')).toBeVisible();

    // Verify Dark / White theme toggle beside bell icon & light/dark font contrast
    const themeBtn = page.getByTestId('theme-toggle-btn');
    await expect(themeBtn).toBeVisible();
    const lightH1Color = await page.locator('h1').evaluate((el) => getComputedStyle(el).color);
    expect(lightH1Color).toBe('rgb(17, 17, 17)');

    await themeBtn.click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    const darkH1Color = await page.locator('h1').evaluate((el) => getComputedStyle(el).color);
    expect(darkH1Color).toBe('rgb(232, 240, 250)');

    await themeBtn.click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    const restoredH1Color = await page.locator('h1').evaluate((el) => getComputedStyle(el).color);
    expect(restoredH1Color).toBe('rgb(17, 17, 17)');
  });

  test('AI Detection Studio validates uploads and runs image + video inference', async ({
    page,
  }) => {
    await signInViaIntroPage(page);
    await page.goto('/studio', { waitUntil: 'networkidle' });

    // Invalid file type validation
    await page.locator('#studio-file-input').setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not an image'),
    });
    await expect(page.getByRole('alert')).toContainText('Unsupported file');

    // Load Sample Road 1 and run image detection
    await page.getByRole('button', { name: /Sample Road 1/i }).click();
    await expect(page.getByText('sample-nh48-pothole.png')).toBeVisible();

    await page.getByRole('button', { name: /Run AI Damage Detection/i }).click();
    await expect(page.getByText(/Detection Details/i)).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: /Save Inspection/i })).toBeVisible();

    // Test comparison modes & zoom
    await page.getByRole('button', { name: 'Side-by-Side' }).click();
    await expect(page.getByText('ORIGINAL', { exact: true })).toBeVisible();
    await expect(page.getByText('AI ANNOTATED', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Annotated', exact: true }).click();
    await page.getByRole('button', { name: 'Zoom in image' }).click();
    await expect(page.getByText('1.5x')).toBeVisible();

    // Test video sample workflow
    await page.getByRole('button', { name: /Dashcam Video/i }).click();
    await page.getByRole('button', { name: /Run AI Damage Detection/i }).click();
    await expect(page.getByText(/Sampled Frames/i)).toBeVisible({ timeout: 20000 });
  });

  test('Infrastructure Map, Analytics, Reports, Settings, and Help interactions work', async ({
    page,
  }) => {
    await signInViaIntroPage(page);

    // Map filters & layer modes
    await page.goto('/map', { waitUntil: 'networkidle' });
    await expect(page.locator('.leaflet-container')).toBeVisible();
    await page.getByRole('button', { name: 'heatmap' }).click();
    await page.getByRole('button', { name: 'Critical', exact: true }).click();
    await expect(page.getByLabel('Selected Damage Location Details')).toBeVisible();

    // Analytics filters
    await page.goto('/analytics', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'all', exact: true }).click();
    await expect(page.getByText('Detection Trends Over Time')).toBeVisible();
    await expect(page.getByText('Geographic Damage Concentration')).toBeVisible();

    // Reports table sort, filter, and detail drawer
    await page.goto('/reports', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Severity/i }).click();
    const firstRow = page.locator('tbody tr').first();
    await firstRow.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: 'Close report details' }).click();

    // Settings health probe
    await page.goto('/settings', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Run Health Check/i }).click();
    await expect(page.getByText('Healthy').first()).toBeVisible();

    // About page
    await page.goto('/help', { waitUntil: 'networkidle' });
    await expect(page.getByText('Core Platform Capabilities')).toBeVisible();
    await expect(page.getByText('Ready to inspect your road network?')).toBeVisible();

    // Live Investigation tab: no canned videos, camera & YOLOv8 stream controls work
    await page.goto('/live', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('YOLOv8 Stream Ready')).toBeVisible();
    await expect(page.locator('video[src*="intro-highway"]')).toHaveCount(0);
    await expect(page.locator('video[src*="sample-highway-dashcam"]')).toHaveCount(0);
    await page.getByRole('button', { name: /CAM-02/i }).click();
    await expect(page.getByText('Awaiting YOLOv8 Live Backend Stream')).toBeVisible();
    await page.getByRole('button', { name: /Camera Grid/i }).click();
    await page.getByRole('button', { name: /Focus View/i }).click();

    // 360 Road View tab: Google Maps Street View iframe + defect logger
    await page.goto('/360', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('iframe[src*="maps.google.com/maps"]')).toBeVisible();
    await page.getByRole('button', { name: 'E', exact: true }).click();
    await expect(page.getByText(/90° Heading/)).toBeVisible();
    await page.getByRole('button', { name: /Record Defect/i }).click();
    await expect(page.getByText('OBS-02 · Pothole')).toBeVisible();

    // Decision Making tab: AI repair decisions, INR cost, repair duration, and analysis graphs
    await page.goto('/decisions', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Cost & Time Predictor')).toBeVisible();
    await expect(page.getByText('Cost (₹) vs. Repair Duration by Severity')).toBeVisible();
    await expect(page.getByText('Predicted Cost Breakdown (INR)')).toBeVisible();
    await expect(page.getByText('Predicted Repair Timeline')).toBeVisible();
  });
});
