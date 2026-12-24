// Chrome often stops drawing hidden tabs, which hangs screenshots. A tiny running screencast keeps them drawn.
export default async ({ page: { screencast } }) => {
  const start = screencast.start.bind(screencast);
  await start({ onFrame: () => {}, size: { width: 16, height: 16 } });
  // Only one can run at a time, so a real recording replaces it.
  screencast.start = async (options) => {
    await screencast.stop();
    return start(options);
  };
};
