// Chrome often stops drawing hidden tabs, which hangs screenshots. A screencast during the shot keeps the tab drawn.
const wrapped = new WeakSet();

function keepDrawing(prototype) {
  if (wrapped.has(prototype)) return;
  wrapped.add(prototype);
  const { screenshot } = prototype;
  prototype.screenshot = async function (options) {
    const { screencast } = this.page?.() ?? this;
    // Fails when a recording is running, which keeps the tab drawn too.
    const started = await screencast.start({ onFrame: () => {} }).then(() => true, () => false);
    try {
      return await screenshot.call(this, options);
    } finally {
      if (started) await screencast.stop();
    }
  };
}

export default async ({ page }) => {
  keepDrawing(Object.getPrototypeOf(page));
  keepDrawing(Object.getPrototypeOf(page.locator("html")));
};
