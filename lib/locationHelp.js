// Fix-it steps for "location isn't working" on a student's phone. Most students have
// iPhones, and iOS hides the switches that matter three menus deep, so we name the exact
// path for their phone and browser instead of saying "check your settings".
//
// Runs in the browser only (it reads navigator.userAgent).

/** Which phone and browser this is, as far as the page can tell. */
export function detectBrowser() {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof document !== "undefined" && "ontouchend" in document);
  const android = /Android/.test(ua);

  // Apps that open links in their own built-in browser. Their location access depends on
  // the app itself, which usually doesn't have it, so the fix is "open in Safari/Chrome".
  const inApp = /Instagram|FBAN|FBAV|FB_IAB|Snapchat|musical_ly|TikTok|BytedanceWebview|LinkedInApp|Twitter|GSA\//.test(ua);

  let browser = "safari";
  if (/CriOS|Chrome\//.test(ua) && !/Edg/.test(ua)) browser = "chrome";
  if (/FxiOS|Firefox\//.test(ua)) browser = "firefox";
  if (/EdgiOS|EdgA|Edg\//.test(ua)) browser = "edge";

  return { ios, android, inApp, browser, label: `${ios ? "ios" : android ? "android" : "other"}-${inApp ? "inapp" : browser}` };
}

const appName = { chrome: "Chrome", firefox: "Firefox", edge: "Edge", safari: "Safari" };

/** iOS path to the switch that controls location for this browser. */
function iosLocationPath(browser) {
  return browser === "safari"
    ? "Settings → Privacy & Security → Location Services → Safari Websites"
    : `Settings → Apps → ${appName[browser]} → Location`;
}

/**
 * Returns { title, steps: string[] } for a failure.
 * `reason`: "denied" | "blocked" | "approximate" | "far" | "timeout" | "unavailable" | "unsupported" | "missing"
 * ("denied" = the student tapped Don't Allow just now; "blocked" = the phone refused
 * without even asking, which means a setting is off.)
 */
export function locationHelp(reason, env = detectBrowser()) {
  const { ios, android, inApp, browser } = env;
  const fallback = "Still stuck? Sign in on the lab kiosk, or ask a mentor to sign you in.";

  if (inApp) {
    return {
      title: "This page is open inside another app, which can't share your location.",
      steps: [
        ios
          ? "Tap the ••• or share button and choose Open in Safari (or copy the link and paste it into Safari)."
          : "Tap the ⋮ menu and choose Open in Chrome (or copy the link into Chrome).",
        "Sign in from there.",
        fallback,
      ],
    };
  }

  if (reason === "denied") {
    return {
      title: "Location was turned down.",
      steps: [
        "Reload this page.",
        'Enter your code again and tap Allow on both pop-ups ("Allow While Using App" and then "Allow").',
        fallback,
      ],
    };
  }

  if (reason === "blocked" || reason === "missing") {
    if (ios) {
      return {
        title: `Your iPhone is blocking location for ${appName[browser]}.`,
        steps: browser === "safari"
          ? [
              "Open Settings → Privacy & Security → Location Services, and make sure the switch at the top is on.",
              'Scroll down to Safari Websites and choose "While Using the App".',
              "On that same screen, turn on Precise Location.",
              "Come back here, reload the page, and try again.",
              fallback,
            ]
          : [
              "Open Settings → Privacy & Security → Location Services, and make sure the switch at the top is on.",
              `Then open ${iosLocationPath(browser)}, choose "While Using the App", and turn on Precise Location.`,
              "Come back here, reload the page, and try again.",
              fallback,
            ],
      };
    }
    if (android) {
      return {
        title: "Your phone is blocking location for this site.",
        steps: [
          "Swipe down from the top of the screen and turn Location on.",
          `In ${appName[browser]}, tap the icon to the left of the web address → Permissions → Location → Allow.`,
          "Reload the page and try again.",
          fallback,
        ],
      };
    }
    return {
      title: "Your browser is blocking location for this site.",
      steps: ["Allow location for this site in your browser's settings, then reload the page.", fallback],
    };
  }

  if (reason === "approximate") {
    return {
      title: "Your phone only shared an approximate location.",
      steps: ios
        ? [
            `Open ${iosLocationPath(browser)}.`,
            "Turn on Precise Location.",
            "Come back here, reload the page, and try again.",
            fallback,
          ]
        : [
            `In ${appName[browser]}, tap the icon left of the web address → Permissions → Location and turn on "Use precise location".`,
            "Make sure Wi-Fi is on, then try again.",
            fallback,
          ],
    };
  }

  if (reason === "far") {
    return {
      title: null, // the server's message ("about 2.3 miles away") says it already
      steps: [
        "If you really are at the lab, turn on Wi-Fi (it helps your phone find itself indoors) and try again.",
        fallback,
      ],
    };
  }

  // timeout / unavailable / unsupported
  return {
    title: "We couldn't find your phone's location.",
    steps: [
      ios
        ? "Check Settings → Privacy & Security → Location Services is on."
        : "Make sure Location is on in your phone's quick settings.",
      "Turn on Wi-Fi, then try again.",
      fallback,
    ],
  };
}
