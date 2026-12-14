(() => {
  if (!document.body) { document.addEventListener('DOMContentLoaded', run, { once: true }); return; }
  run();
  function run() {
    if (new URLSearchParams(location.search).get('layout-diagnostics') !== '1') return;
    const launch = document.createElement('button');
    launch.textContent = 'Layout diagnostics';
    launch.style.cssText = 'position:fixed;right:8px;top:max(8px,env(safe-area-inset-top));z-index:2147483647;background:white;color:#111;border:1px solid;padding:6px;font:14px system-ui';
    document.body.append(launch);

    const rect = element => element.getBoundingClientRect().toJSON();
    const properties = [
      'display', 'position', 'box-sizing', 'width', 'height', 'min-height',
      'max-height', 'top', 'right', 'bottom', 'left', 'padding-top',
      'padding-right', 'padding-bottom', 'padding-left', 'margin-top',
      'margin-right', 'margin-bottom', 'margin-left', 'overflow-y', 'flex',
      'border-top-width', 'border-bottom-width', 'background-color'
    ];
    function measure(selector) {
      const element = document.querySelector(selector);
      if (!element) return null;
      const style = getComputedStyle(element);
      return {
        rect: rect(element), clientHeight: element.clientHeight,
        scrollHeight: element.scrollHeight,
        styles: Object.fromEntries(properties.map(key => [key, style.getPropertyValue(key)]))
      };
    }

    function viewportProbe() {
      const probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;width:0;height:0';
      const edges = ['top', 'right', 'bottom', 'left'];
      for (const edge of edges) probe.style.setProperty('padding-' + edge, 'env(safe-area-inset-' + edge + ', 0px)');
      document.body.append(probe);
      const safeArea = Object.fromEntries(edges.map(edge => [edge, getComputedStyle(probe).getPropertyValue('padding-' + edge)]));
      const viewportUnits = {};
      for (const unit of ['vh', 'dvh', 'svh', 'lvh']) {
        const value = '100' + unit;
        probe.style.height = value;
        viewportUnits[value] = CSS.supports('height', value) ? getComputedStyle(probe).height : null;
      }
      probe.remove();
      return { safeArea, viewportUnits };
    }

    async function workerInfo() {
      const controller = navigator.serviceWorker?.controller;
      if (!controller) return { controlling: false };
      return new Promise(resolve => {
        const channel = new MessageChannel();
        const finish = details => {
          clearTimeout(timeout);
          channel.port1.close();
          resolve({ controlling: true, script: new URL(controller.scriptURL).pathname, ...details });
        };
        const timeout = setTimeout(() => finish({ response: 'No diagnostic response. Worker may still be updating.' }), 1500);
        channel.port1.onmessage = event => finish(event.data);
        controller.postMessage({ type: 'MYCAR_LAYOUT_DIAGNOSTICS' }, [channel.port2]);
      });
    }

    launch.addEventListener('click', async () => {
      // Capture before opening the panel so it cannot affect the measured viewport.
      const viewport = window.visualViewport;
      const data = {
        build: 'staging-1.0.1-ios-diagnostics.1',
        screen: { width: screen.width, height: screen.height, availWidth: screen.availWidth, availHeight: screen.availHeight },
        devicePixelRatio,
        window: { innerWidth, innerHeight, outerWidth, outerHeight },
        documentClientHeight: document.documentElement.clientHeight,
        visualViewport: viewport && { height: viewport.height, width: viewport.width, offsetTop: viewport.offsetTop, offsetLeft: viewport.offsetLeft, scale: viewport.scale },
        standalone: { displayMode: matchMedia('(display-mode: standalone)').matches, navigatorStandalone: navigator.standalone ?? null },
        viewportMeta: document.querySelector('meta[name="viewport"]')?.content,
        ...viewportProbe(),
        elements: Object.fromEntries([
          ['html', 'html'], ['body', 'body'], ['shell', '#mycar-app-shell'],
          ['header', '#mycar-app-shell > header'], ['scrollContainer', '#main-content'],
          ['navigation', '#mycar-app-shell > nav'], ['navigationButton', '#mycar-app-shell > nav > button']
        ].map(([name, selector]) => [name, measure(selector)]))
      };
      data.serviceWorker = await workerInfo();
      const panel = document.createElement('dialog');
      panel.setAttribute('aria-label', 'Layout diagnostics');
      panel.style.cssText = 'position:fixed;inset:8px;margin:auto;max-width:calc(100% - 16px);max-height:80%;overflow:auto;background:white;color:#111;border:1px solid;padding:12px;font:14px system-ui';
      const output = document.createElement('pre');
      output.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;font:12px monospace';
      output.textContent = JSON.stringify(data, null, 2);
      const copy = document.createElement('button');
      copy.textContent = 'Copy Diagnostics';
      const close = document.createElement('button');
      close.textContent = 'Close';
      const status = document.createElement('p');
      status.setAttribute('role', 'status');
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(output.textContent);
          status.textContent = 'Diagnostics copied.';
        } catch {
          const range = document.createRange();
          range.selectNodeContents(output);
          const selection = getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          status.textContent = 'Use the system Copy command.';
        }
      };
      close.onclick = () => panel.close();
      panel.addEventListener('close', () => panel.remove(), { once: true });
      panel.append(copy, close, status, output);
      document.body.append(panel);
      panel.showModal();
    });
  }
})();
