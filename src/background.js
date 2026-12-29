/*
 * Opens the extension settings window when the toolbar / extensions-area icon
 * is clicked. Using an explicit action click keeps this working in browsers
 * where the extensions menu does not automatically open an action popup.
 */
chrome.action.onClicked.addListener(() => {
  const url = chrome.runtime.getURL('popup.html');
  const createWindow = () => {
    try {
      chrome.windows.create(
        { url: url, type: 'popup', width: 390, height: 660, focused: true },
        () => {
          if (chrome.runtime.lastError) chrome.tabs.create({ url: url });
        }
      );
    } catch (_error) {
      chrome.tabs.create({ url: url });
    }
  };
  createWindow();
});
