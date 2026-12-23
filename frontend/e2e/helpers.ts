import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Page } from "@playwright/test";

// Creates a session directly through the backend and returns its code.
export async function createRoom(request: APIRequestContext): Promise<string> {
  const response = await request.post("http://localhost:8100/rooms", {
    data: { companion_name: "Marco", place: "along the river", rider_name: "Carlo" },
  });
  return (await response.json()).code;
}

// During the ride the links, the sensors and the test tools are in a closed section.
export async function openSettings(staff: Page) {
  await staff.locator("summary", { hasText: "Settings" }).click();
}

// axe-core checks a page against the accessibility rules it can test by
// itself (contrast, labels, roles…). It can't judge everything, for example
// whether a text is easy to understand, so people still need to check too.
const WCAG_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

export async function expectAccessible(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
  expect(result.violations).toEqual([]);
}

// The rider's screen has stricter rules.
export async function expectAccessibleForRider(page: Page) {
  await expectAccessible(page);

  // AAA contrast (7:1) instead of AA (4.5:1).
  const contrast = await new AxeBuilder({ page }).withRules(["color-contrast-enhanced"]).analyze();
  expect(contrast.violations).toEqual([]);

  // Buttons of at least 72 x 72 pixels.
  for (const button of await page.getByRole("button").all()) {
    const box = await button.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(72);
    expect(box!.width).toBeGreaterThanOrEqual(72);
  }

  // Every visible text is at least 24 pixels.
  const smallTexts = await page.locator("main *:not(.sr-only)").evaluateAll((elements) =>
    elements
      .filter((element) =>
        [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim()),
      )
      .filter((element) => parseFloat(getComputedStyle(element).fontSize) < 24)
      .map((element) => element.textContent),
  );
  expect(smallTexts).toEqual([]);

  // Nothing to scroll.
  const scrolls = await page.evaluate(
    () => document.documentElement.scrollHeight > window.innerHeight,
  );
  expect(scrolls).toBe(false);
}
