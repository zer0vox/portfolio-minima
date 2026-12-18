type Turnstile = {
  render: (node: HTMLElement, options: {
    sitekey: string;
    action: string;
    appearance: "interaction-only";
    theme: "light" | "dark";
    size: "flexible";
    retry: "never";
    callback: (token: string) => void;
    "error-callback": () => boolean;
    "expired-callback": () => void;
    "timeout-callback": () => void;
  }) => string;
  remove: (widget: string) => void;
};

let scriptReady: Promise<Turnstile> | undefined;
function loadScript() {
  if (scriptReady) return scriptReady;
  scriptReady = new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    const timer = window.setTimeout(fail, 12000);
    function fail() {
      clearTimeout(timer);
      script.remove();
      scriptReady = undefined;
      reject(new Error("Verification unavailable"));
    }
    script.onload = () => {
      clearTimeout(timer);
      const api = (window as Window & { turnstile?: Turnstile }).turnstile;
      if (api) resolve(api);
      else fail();
    };
    script.onerror = fail;
    script.async = true;
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    document.head.appendChild(script);
  });
  return scriptReady;
}

export async function verify(node: HTMLElement, signal: AbortSignal) {
  const res = await fetch("/api/messages", { signal, cache: "no-store" });
  if (!res.ok) throw new Error("Inbox unavailable");
  const { siteKey } = await res.json();
  if (!siteKey) throw new Error("Missing widget");
  const api = await loadScript();
  if (signal.aborted) throw new Error("Cancelled");
  let id: string | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const fail = () => { reject(new Error("Verification expired")); return true; };
      signal.addEventListener("abort", fail, { once: true });
      id = api.render(node, {
        sitekey: siteKey,
        action: "portfolio",
        size: "flexible",
        theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
        appearance: "interaction-only",
        retry: "never",
        callback: resolve,
        "error-callback": fail,
        "expired-callback": fail,
        "timeout-callback": fail,
      });
    });
  } finally {
    if (id !== undefined) api.remove(id);
  }
}
