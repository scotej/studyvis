// Single source of truth for user-facing copy. V3-P8 (DESIGN-SYSTEM §14).
//
// Voice rules — short, direct, second person, no hype, no emoji-cheer.
// Periods on full sentences; none on labels and button text. "Couldn't",
// not "Could not". Specific over generic.
//
// This is a single-locale module, not i18n. The goal is one place to find
// (and proofread) every word the user reads. JSX-laden strings live in
// their components as small fragments around a `<Kbd>` or an inline link;
// their text-only halves still live here.
//
// Coverage exceptions, by design:
//   - Tray menu items live in src-tauri/src/lib.rs (the Rust binary owns
//     the native menu; they can't be hot-pulled from JS).
//   - Storybook stories and the dev-only `/style` route inline their own
//     demo wording so the previews are self-contained.
//   - Model-catalogue data (display name, blurb, license) lives in
//     features/ai/models.ts — that's metadata, not UI copy.
//
// New strings: add them here, then reference. scripts/check-strings.ts
// guards against raw literals slipping back into components.

import type { AuditEventKind } from './lib/audit-types'

const ELLIPSIS = '…'

export const strings = {
  turnBrokerBrowser: {
    title: 'StudyVis account connection',
    complete: 'Sign-in complete. Return to StudyVis to confirm this account.',
    failed: 'Sign-in could not be completed. Return to StudyVis and try again.',
  },
  mirror: {
    title: 'Browser companion',
    open: 'Use a browser',
    intro:
      'Use this session from another device on the same network. This desktop keeps your identity, friends, history, and AI engine.',
    start: 'Start browser companion',
    stop: 'Stop browser companion',
    starting: 'Starting browser companion',
    expired:
      'This companion link has expired. Start it again for a new pairing password.',
    restart: 'Restart browser companion',
    stopFailed: "Couldn't stop the browser companion. Try again.",
    connected: 'Browser connected',
    waiting: 'Waiting for your browser',
    resumed: 'Controls stay here while the desktop reconnects.',
    takeover:
      'Desktop capture is paused. Choose your camera, microphone, and screen in the browser. Stop the companion to use this desktop again.',
    disconnected: 'Desktop disconnected.',
    disconnectedDetail:
      'Your session continues on the desktop. If StudyVis closed or restarted, rejoin the session there. This page reconnects automatically.',
    pairing: 'Connect to your desktop',
    password: 'Pairing password',
    pair: 'Connect',
    pairingHelp: 'Enter the password shown in StudyVis on your desktop.',
    certificateSetup: 'First-time certificate setup',
    certificate:
      'Copy the certificate download link and open it on the browser device. Compare its fingerprint below, then trust the certificate on that device before opening the HTTPS secure link.',
    certificateDownload: 'Copy certificate download link',
    certificateCopied: 'Certificate link copied.',
    savedReport:
      'Your report is available here while the desktop is disconnected.',
    reportNotCached:
      "Download this report to keep it. This browser couldn't save an offline copy, so reloading will lose this view.",
    fingerprint: 'Certificate fingerprint',
    link: 'HTTPS secure link',
    linkHelp:
      'Copy the entire link, including https://, and open it on your other device. On your first visit, complete the certificate setup below.',
    copy: 'Copy link',
    copied: 'Companion link copied.',
    copyFailed: "Couldn't copy the link.",
    // #515 — reachability help for the desktop companion panel.
    companionResumed: 'Browser companion reconnected.',
    otherAddresses: 'Other addresses on this computer',
    otherAddressesHelp:
      'If the link above doesn’t open on your other device, try one of these. Virtual network and VPN adapters usually aren’t reachable.',
    useAddress: 'Use this address',
    usingAddress: 'In use',
    loopbackOnly:
      'This network didn’t give your computer a local address other devices can reach. Connect both devices to the same Wi-Fi or wired network, then restart the browser companion. Until then, the link below works only in a browser on this computer.',
    troubleshooting: 'Can’t connect?',
    troubleshootingSteps: [
      'Make sure both devices are on the same Wi-Fi or wired network.',
      'Guest, hotel, and some school networks keep devices from reaching each other. Try a home network or a phone hotspot.',
      'Allow StudyVis through your firewall. On Windows, networks set to Public block other devices — set this network to Private.',
      'Try another address on this computer from the list above.',
    ],
    blockedNetwork: (address: string) =>
      `A device at ${address} tried to connect, but it isn’t on a private local network. VPNs and carrier networks use addresses like this. Connect both devices to the same local network.`,
    certificateRejected: (address: string) =>
      `A device at ${address} reached this computer but hasn’t trusted its certificate yet. Finish the first-time certificate setup on that device.`,
    failed: "Couldn't start the browser companion.",
    pairFailed: "Couldn't connect. Check the password and local certificate.",
    pairRateLimited: 'Too many pairing attempts. Wait a minute and try again.',
    pairInUse:
      'Another browser is using this companion. Stop and restart the companion on the desktop to switch browsers.',
    sessionMoved:
      'This session is open in another tab. Use that tab, or connect again here to take control.',
    controlFailed: "Couldn't complete that action. Try again.",
    messageSendFailed: "Couldn't send your message. Try again.",
    imageSendFailed: "Couldn't send that image. Try again.",
    inviteFailed: "Couldn't send the invitation. Try again.",
    dismissError: 'Dismiss',
    enableMedia: 'Enable camera and microphone',
    retryMedia: 'Try camera and microphone again',
    enableAudio: 'Enable session audio',
    enableAudioShort: 'Enable',
    audioRow: 'Session audio',
    audioHelp:
      "Press this if you can't hear your friends. Browsers hold sound back until you do.",
    mediaHelp:
      'Use this device’s camera and mic. The mic starts muted. Hold Talk, or choose Keep mic on to talk while using another tab.',
    keepMicrophoneOn: 'Keep mic on',
    muteMicrophone: 'Mute mic',
    backgroundTalkHelp:
      'Hold to talk works while this tab has focus. Choose Keep mic on before switching tabs or apps, then Mute mic when finished. Closing or disconnecting the companion mutes it.',
    screenHelp:
      'Choose a screen for local AI checks. Sharing with friends is a separate control.',
    screenRow: 'Screen for AI',
    screenCapture: 'Choose screen for AI',
    screenCaptureShort: 'Choose',
    screenUnavailable:
      'This browser cannot capture a screen. Camera, microphone, chat, text AI, timers, and incoming screens remain available. AI focus checks stay paused.',
    screenFailed: "Couldn't capture the screen. Try again and choose a screen.",
    screenStop: 'Stop screen capture',
    screenStopShort: 'Stop',
    controls: 'Session controls',
    controlGroups: { session: 'Session', ai: 'AI', device: 'This device' },
    aiAction: 'Talk to AI',
    aiDisabled: 'Enable AI on the desktop and select a model to use it here.',
    aiEnable: 'Enable AI checks',
    aiToggleHelp:
      'AI runs on the desktop and checks only the camera and screen you choose here.',
    notifications: 'Enable browser notifications',
    notificationsTest: 'Test browser notifications',
    notificationsTestBody:
      'Browser notifications are ready for this study session.',
    notificationsEnabled:
      'Notifications enabled. A test notification was sent. If it is hidden, check your system notification settings and Do Not Disturb.',
    notificationsPending:
      'Allow notifications when the browser asks. Permission is needed for alerts outside this tab.',
    notificationsFailed:
      'Notifications are allowed, but this browser could not display one. Check site and system notification settings, then try again.',
    notificationsUnavailable:
      'Browser notifications are unavailable here. On iPad, add the companion to your Home Screen and open it there. Session events still appear in the app.',
    notificationsDenied:
      'Notifications are blocked in this browser. Allow them in its site settings.',
    keepAwake: 'Keep screen awake',
    awakeUnavailable: 'This browser cannot keep the screen awake.',
    topic: 'Study topic',
    updateTopic: 'Update topic',
    updateTopicShort: 'Update',
    ended:
      'This study session has ended. Return to StudyVis on your desktop for your report.',
    disconnectRow: 'This browser',
    disconnect: 'Disconnect this browser',
    disconnectShort: 'Disconnect',
    invalidSnapshot:
      'The desktop sent an incompatible session. Update StudyVis and reconnect.',
    offlineImages: 'Images will return when the desktop reconnects.',
    reconnecting: `Reconnecting to your desktop${ELLIPSIS}`,
    reconnectingDetail:
      'Your camera, microphone, and screen stay on for a moment while it reconnects.',
    notificationsTitle: 'Browser notifications',
    notificationsReady:
      'Notifications are on for this browser. Send a test to check your system settings.',
    secondsRemaining: (seconds: number) =>
      `Pairing expires in ${seconds} seconds.`,
    elapsed: (minutes: number) => `${minutes} min`,
  },
  app: {
    name: 'StudyVis',
    homeSrHeading: 'StudyVis',
    sessionSrHeading: 'Study session',
    error: {
      title: 'Something went wrong',
      body: 'A part of StudyVis ran into an unexpected error. Your identity, friends, and history are safe.',
      retry: 'Try again',
    },
  },

  common: {
    loading: `Loading${ELLIPSIS}`,
    on: 'On',
    off: 'Off',
    actions: {
      continue: 'Continue',
      cancel: 'Cancel',
      back: 'Back',
      close: 'Close',
      save: 'Save',
      retry: 'Retry',
      remove: 'Remove',
      open: 'Open',
      copy: 'Copy',
      copied: 'Copied',
      gotIt: 'Got it',
      tryAgain: 'Try again',
      skipForNow: 'Skip for now',
      notNow: 'Not now',
      forget: 'Forget',
      reset: 'Reset',
      restart: 'Restart',
    },
    errors: {
      copyToClipboard: "Couldn't copy to clipboard.",
      savingIdentity: "Couldn't save your identity.",
    },
    time: {
      justNow: 'just now',
      secondsAgo: (n: number) => `${n}s ago`,
      minutesAgo: (n: number) => `${n}m ago`,
      hoursAgo: (n: number) => `${n}h ago`,
    },
  },

  diagnostics: {
    defaultFilename: 'studyvis-diagnostics.zip',
    filterName: 'ZIP archive',
    downloadCta: 'Download diagnostics',
    preparingCta: `Preparing${ELLIPSIS}`,
    downloadAriaLabel: 'Download StudyVis app and local AI engine diagnostics',
    savedToast: 'Diagnostics saved.',
    errorToast: "Couldn't save the diagnostics.",
  },

  onboarding: {
    welcome: {
      ariaLabel: 'Welcome',
      cta: 'Set up StudyVis',
      heading: "Let's set you up.",
      body: 'StudyVis is a quiet place to study with friends. No account, no server, no audience. Just you, your friends, and the work.',
    },
    identityChoice: {
      ariaLabel: 'Set up your identity',
      heading: 'Set up your identity',
      body: 'New to StudyVis, or moving to a new device? Either way, no account and no server.',
      createCta: 'Create a new identity',
      createHelp:
        'You get a new identity on this device. Next, you write down 24 words, the only way to get it back.',
      recoverCta: 'I have a 24-word backup',
      recoverHelp:
        "Your 24 words bring the same identity to this device. Your friends list isn't part of it, so you'll pair with them again.",
    },
    displayName: {
      ariaLabel: 'Pick a display name',
      heading: 'What should friends see?',
      body: 'Pick anything: your name, a nickname, an emoji. You can change it in Settings.',
      label: 'Display name',
      saveErrorFallback: "Couldn't save your name.",
    },
    permissions: {
      ariaLabel: 'Permissions',
      heading: 'A few permissions to study together',
      body: 'StudyVis only asks for what a session needs.',
      bodyDetail: 'You can change any of these later in Settings.',
      privacyNote:
        'Video and audio go straight to your friends. Nothing is recorded, nothing touches a server.',
      listAriaLabel: 'Permission list',
      headphonesHint:
        'Use headphones if you can. Built-in mics and speakers tend to echo once a few friends are talking.',
      denialNote: 'You can grant any of these later in Settings.',
      reopenHint:
        'After you allow camera or microphone in System Settings, reopen StudyVis so it takes effect.',
      grantedAriaLabel: (title: string) => `${title} permission granted`,
      grantedLabel: 'Granted',
      grantCta: 'Grant',
      tryAgainCta: 'Try again',
      openSettingsCta: 'Open settings',
      openSettingsErrorFallback: "Couldn't open System Settings.",
      rows: {
        camera: {
          title: 'Camera',
          description: 'Lets your friends see you while you study together.',
        },
        microphone: {
          title: 'Microphone',
          description: 'Stays muted until you hold the talk key or button.',
        },
        notifications: {
          title: 'Notifications',
          description: "So you see invites when StudyVis isn't focused.",
        },
      },
    },
    addFriend: {
      ariaLabel: 'Add your first friend',
      heading: 'Add your first friend',
      body: 'You and a friend each make a one-time code. Pasting it on the other side pairs you.',
      bodyDetail: 'After that, sessions are one click.',
      addCta: 'Add a friend',
      skipHelp: 'You can add friends from the home screen whenever you like.',
      pairedHeading: 'Your first friend',
      paired: 'Paired. Now invite them to a session.',
      pairedDetail: "They'll be in your friends list when you're done.",
    },
    tutorial: {
      ariaLabel: 'How a session works',
      cta: 'Get started',
      heading: 'How a session works',
      body: 'Four things to know. You can re-read this any time from Settings.',
      listAriaLabel: 'Four tips',
      cards: {
        invite: {
          title: 'Invite a friend',
          body: "Click a friend in your list. Their app will ring; if they take the call, you're in a session together.",
        },
        talk: {
          title: 'Talk when you mean to',
          bodyBeforeKbd: "You're muted by default. Hold ",
          bodyAfterKbd:
            ' to talk; let go to mute. On Wayland, use the in-session Hold to talk button instead.',
        },
        leave: {
          title: 'Leave any time',
          body: 'Click Leave to drop out. If that was a mistake, you can rejoin for 20 seconds. Anyone still there can keep studying.',
        },
        ai: {
          title: 'AI is optional',
          body: 'AI starts off. Download and choose a model in Settings → AI. Benchmark before a session — or while AI is off in one — for timing tuned to this computer; you can still use the model without it.',
        },
      },
    },
    step: {
      progressAriaLabel: (current: number, total: number) =>
        `Step ${current} of ${total}`,
      // The dialogue box, before the cursor is on a choice.
      choiceIdle: 'Point at a choice to see what it does.',
    },
  },

  identity: {
    sessionRestoreBlocked:
      'Leave and save the current session before restoring a different identity.',
    sessionStartBlocked:
      'Your identity is being restored. Wait for it to finish before starting a session.',
    commitInProgress:
      'An identity update is still finishing. Try again in a moment.',

    secretServiceError:
      'Unlock your Linux keyring, then try again. StudyVis needs gnome-keyring, KWallet, KeePassXC, or another Secret Service provider to protect your identity keys.',
    setup: {
      ariaLabel: 'Save your recovery phrase',
      heading: 'Save these 24 words somewhere safe',
      body: 'If you lose this computer, these words are the only way to get this identity back. Pen and paper. There is no cloud copy.',
      // Shown when creating a new identity is refused because this device's
      // keychain already holds keys (e.g. identity.json was deleted but the
      // keychain entry survived). Creating fresh would abandon those keys, so
      // we steer the user back to the restore-from-backup path instead.
      keysExistError:
        'This device already has identity keys. Go back and choose "I have a backup" to restore them.',
    },
    backup: {
      wordlistAriaLabel: '24-word recovery phrase',
      copyAriaLabel: 'Copy 24 words to clipboard',
      copyCta: 'Copy to clipboard',
      copiedCta: 'Copied',
      acknowledge:
        "I've saved these words. I understand losing them means losing this identity.",
    },
    recover: {
      input: {
        ariaLabel: 'Recover your identity',
        cta: 'Recover',
        heading: 'Recover your identity',
        body: 'Type or paste your 24-word backup. The same keys come back on this device.',
        label: 'Recovery phrase',
        placeholder: 'ocean ladder cinnamon trumpet …',
        countLabel: (entered: number, total: number) =>
          `${entered} / ${total} words`,
        replaceNote: 'Replaces the identity on this device.',
      },
      confirm: {
        ariaLabel: 'Confirm replacing your identity',
        heading: 'Replace the identity on this device?',
        body: "This writes recovered keys over the ones already here. The current identity stays only on whatever device still has it, and this can't be undone.",
        cta: 'Replace identity',
        // The picture of what happens: words → device.
        from: 'Your 24 words',
        to: 'This device',
      },
      // D5 — shown only when the typed words recompute to a DIFFERENT identity
      // than the one already on this device. The replacement is real and
      // friends won't recognize the new key until you re-pair, so the copy
      // names that consequence plainly without scare tactics.
      confirmDifferent: {
        ariaLabel: 'Confirm replacing with a different identity',
        heading: 'These are different words.',
        body: "This backup is a different identity from the one on this device. Restoring it replaces your current identity — friends who know your current key won't recognize the new one until you pair with them again. This can't be undone.",
        cta: 'Replace identity',
      },
      done: {
        ariaLabel: 'Identity restored',
        cta: 'Continue',
        heading: 'Identity restored.',
        body: "Your friends list didn't come with it. They don't know this device is you yet, so you'll pair with them again.",
        // D5 — same words re-committed over the identity already on this
        // device: friends and history are untouched, so the re-pair copy
        // above would be false here.
        bodySame:
          'Same identity, same device — your friends and history are untouched.',
      },
      errors: {
        empty: 'Type your 24-word backup to continue.',
        short: (wordCount: number) =>
          `That's ${wordCount} words. A backup has 24.`,
        long: (wordCount: number) =>
          `That's ${wordCount} words. A backup has exactly 24.`,
        invalid:
          "Those 24 words don't add up. Check for a typo or a word out of place against your written copy.",
        // `shown` is the (up to 3) named tokens, `total` the full count of
        // words that aren't in the backup wordlist. Reads correctly at
        // total = 24 (a comma-paste where every token is flagged).
        unknownWords: (shown: string[], total: number) => {
          const quoted = shown.map((w) => `"${w}"`)
          if (total === 1) {
            return `${quoted[0]} isn't a backup word — check it against your written copy.`
          }
          const remaining = total - shown.length
          const named =
            remaining > 0
              ? `${quoted.join(', ')}, and ${remaining} more`
              : quoted.join(', ')
          return `${named} aren't backup words — check them against your written copy.`
        },
      },
    },
    // D1 — shown when identity.json exists but couldn't be read. The keys are
    // still in the keychain; this screen never offers create-new (which would
    // overwrite them), only Retry and Recover-from-backup.
    loadError: {
      ariaLabel: "Couldn't read your identity",
      heading: "We couldn't read your identity file",
      body: "Your identity didn't load this time. Your keys are still safe in this device's keychain — this is usually a temporary read issue, so trying again often fixes it.",
      recoverNote:
        'Still stuck? If you have your 24-word backup, you can restore your identity from it.',
      retryCta: 'Try again',
      retryHelp: 'Reads the file again. Nothing is changed or deleted.',
      recoverCta: 'Restore from backup',
      recoverHelp:
        'You type your 24 words on the next screen. StudyVis asks before it replaces anything.',
    },
    // #47 E1 — identity.json parsed fine but the keychain holds no private
    // keys (file-level backup restore, keychain/Credential Manager reset).
    // Signing and decrypting are impossible, so the 24-word restore leads;
    // retrying is offered only as the check-again fallback.
    keysMissing: {
      ariaLabel: 'Identity keys are missing',
      heading: 'Your identity keys are missing from this device',
      body: "Your identity file is fine, but this device's keychain no longer has the private keys behind it — this can happen after restoring files onto a new machine or resetting the keychain. Restore from your 24-word backup to get them back.",
      recoverNote:
        'Restoring from your 24-word backup brings back the exact same identity — your friends and history stay intact.',
      retryCta: 'Check again',
      retryHelp: 'Looks for the keys again. Nothing is changed or deleted.',
      recoverCta: 'Restore from backup',
      recoverHelp:
        'You type your 24 words on the next screen. StudyVis asks first if they belong to a different identity.',
    },
    keysInvalid: {
      ariaLabel: 'Identity keys need recovery',
      heading: 'Your identity file and protected keys do not match',
      body: "StudyVis couldn't verify both identity keys against your identity file. A partial restore or damaged credential can cause this. Restore from the 24-word backup for the identity you want to keep before pairing or starting a session.",
      recoverNote:
        'Use your original backup to keep the same identity, friends, and history.',
      retryCta: 'Check again',
      retryHelp: 'Compares them again. Nothing is changed or deleted.',
      recoverCta: 'Restore from backup',
      recoverHelp:
        'You type your 24 words on the next screen. StudyVis asks first if they belong to a different identity.',
    },
    // identity.json parsed, but the OS credential store rejected the probe.
    // This is deliberately separate from keysMissing: a locked provider does
    // not prove the keys are gone, and offering recovery could overwrite them.
    keychainUnavailable: {
      ariaLabel: 'Identity keychain is unavailable',
      heading: 'Unlock your keychain to continue',
      body: "StudyVis found your identity file, but couldn't open the protected keys in this device's credential store. Unlock it, then try again. On Linux, start or unlock gnome-keyring, KWallet, KeePassXC, or another Secret Service provider.",
      recoverNote:
        "StudyVis hasn't treated your keys as missing and won't overwrite them while the credential store is unavailable.",
      retryCta: 'Try again',
      retryHelp: 'Opens the credential store again. Unlock it first.',
    },
  },

  friends: {
    // Stored by the friends store when the local friends table can't be
    // read; friendly stand-in for the raw backend string (which goes to the
    // console instead).
    loadError: "Couldn't load your friends list.",
    list: {
      heading: 'Friends',
      navAriaLabel: 'Main menu',
      addCta: 'Add friend',
      // The dialogue box under the list, until the cursor is on a friend.
      dialogueIdle: "Point at a friend to see if they're around.",
      empty: 'Add a friend to start studying together.',
      // What happens once you have a friend, in three pictures.
      emptySteps: {
        ariaLabel: 'How it works',
        swap: 'Swap codes',
        invite: 'Send an invite',
        study: 'Study together',
      },
      nameHeading: 'Name',
      lastTogetherHeading: 'Last together',
      available: 'Available',
      // I74 — relay heartbeats are landing but no P2P heartbeat has for the
      // settle window: the friend is genuinely around, and a video session
      // very likely won't connect. Both facts in one short label.
      availableLimited: 'Available · limited connection',
      offline: 'Offline',
      // I74 — session-scoped recency once a friend drops offline. Beyond a
      // day we stop counting and show the plain label.
      offlineSeen: {
        justNow: 'Offline · seen just now',
        minutesAgo: (n: number) => `Offline · seen ${n} min ago`,
        hoursAgo: (n: number) => `Offline · seen ${n} hr ago`,
      },
      // The dialogue box while the cursor is on a friend: what it means for
      // you, then the detail.
      explain: {
        available: (name: string) => `${name} is available.`,
        availableDetail: 'Invite them to start a session.',
        limited: (name: string) =>
          `${name} is available, but a direct connection isn't forming.`,
        limitedDetail:
          'You can see each other, but a video session may not connect.',
        offline: (name: string) => `${name} is offline.`,
        offlineDetail: "You can invite them when they're back.",
        seenJustNow:
          "They left just now. You can invite them when they're back.",
        seenMinutesAgo: (n: number) =>
          `They were last around ${n} minutes ago. You can invite them when they're back.`,
        seenHoursAgo: (n: number) =>
          `They were last around ${n} hour${n === 1 ? '' : 's'} ago. You can invite them when they're back.`,
      },
      // I74 — shown once above the list while ANY friend is in the limited
      // state; the one place that says what to do about it.
      limitedHint: {
        label: 'Limited connection',
        help: "A TURN relay passes your video along when a direct connection can't form.",
        body: "Some friends can't reach you directly, so video sessions may not connect. A TURN relay in Network settings usually fixes this.",
        cta: 'Network settings',
      },
      inviteCta: 'Invite',
      inviteAriaLabel: (name: string) => `Invite ${name}`,
      // Always beside the words "Last together", here and in Settings → Friends.
      lastTogether: {
        never: 'Not yet',
        today: 'Today',
        yesterday: 'Yesterday',
        daysAgo: (n: number) => `${n} days ago`,
        weeksAgo: (n: number) => `${n} week${n === 1 ? '' : 's'} ago`,
        monthsAgo: (n: number) => `${n} month${n === 1 ? '' : 's'} ago`,
        yearsAgo: (n: number) => `${n} year${n === 1 ? '' : 's'} ago`,
      },
    },
    addDialog: {
      missingName: {
        title: 'Finish onboarding first',
        body: "Pick a display name in onboarding first. It's how friends will see you when you pair.",
        cta: 'Got it',
      },
      pair: {
        title: 'Add a friend',
        description: (wordCount: number) =>
          `Share a one-time ${wordCount}-word code over any chat. The code is good for one pairing and then discarded.`,
        tabs: {
          generate: 'Generate code',
          enter: 'Enter code',
        },
      },
      host: {
        codeAriaLabel: 'One-time pairing code',
        qrAlt: 'QR code containing your one-time pairing link',
        qrCaption:
          'Have your friend scan this, or send them the words or the link.',
        // F9 — the ~10-minute one-time-use lifetime is otherwise invisible.
        freshnessNote:
          "One-time use. If it's been a while, close and reopen this for a fresh code.",
        copyAriaLabel: 'Copy pairing link to clipboard',
        copyCta: 'Copy link',
        copiedCta: 'Copied',
        connected: 'Friend joined. Exchanging keys.',
        waiting: 'Waiting for your friend to enter the code.',
        stillWaiting:
          'Still waiting. Make sure your friend opened the Enter-code tab and typed this exact code.',
        // F1 — distinct from stillWaiting: this blames the network, not the
        // friend. Shown when trystero reports a join error (e.g. the relays
        // are unreachable, or the other side is on a different code).
        networkTrouble:
          'Trouble reaching the network. Check your connection — some school or office networks block it. You can see relay status in Settings → Network.',
        // F5 — peer arrived but no direct link formed (strict NAT, no TURN).
        linkStalled:
          "Connected to the network, but couldn't open a direct link to your friend. A strict firewall or NAT may be in the way — add a relay or TURN server in Settings → Network and try again.",
        introBody: (wordCount: number) =>
          `We'll generate ${wordCount} words. Send them to your friend over any messenger; they enter them on the other tab.`,
        generateCta: 'Generate code',
      },
      join: {
        ariaLabel: 'Pairing code words',
        wordAriaLabel: (index: number) => `Word ${index}`,
        notInWordlistSr: 'Not a valid BIP39 word',
        connected: 'Friend joined. Exchanging keys.',
        searching: 'Looking for your friend on the network.',
        hint: (wordCount: number) =>
          `Type the ${wordCount} words, or paste the code or link your friend sent. A word that isn't on the list gets a cross.`,
        validCount: (valid: number, total: number) =>
          `${valid} / ${total} valid`,
        notInWordlist: (count: number) => `${count} not in wordlist`,
        checksumHint:
          "These are all real words, but they don't form a valid code — check for a mistyped or swapped word.",
        pasteFailed:
          "Couldn't read a code from the clipboard. Paste it into a box instead.",
        scanCta: 'Scan QR',
        scanHint: "Point your camera at the QR code on your friend's screen.",
        scanAria: 'Camera preview for scanning a pairing QR code',
        scanNotRecognized: "That QR isn't a StudyVis pairing code.",
        cameraFailed:
          "Couldn't open the camera. Check its permission, or paste the code instead.",
        stillSearching:
          'Still searching. Make sure the other device generated this exact code and is online.',
        // F1 — network-trouble variant of stillSearching (blames the network,
        // not the other device).
        networkTrouble:
          'Trouble reaching the network. Check your connection — some school or office networks block it. You can see relay status in Settings → Network.',
        // F5 — peer found but no direct link formed (strict NAT, no TURN).
        linkStalled:
          "Found your friend, but couldn't open a direct link. A strict firewall or NAT may be in the way — add a relay or TURN server in Settings → Network and try again.",
        clearCta: 'Clear',
        pasteCta: 'Paste',
        connectCta: 'Connect',
      },
      success: {
        title: (name: string) => `Paired with ${name}.`,
        body: "They're now in your friends list.",
      },
      errors: {
        savingFriend: "Couldn't save your new friend.",
        pairingFailed: "Couldn't pair. Try again?",
      },
      defaultFriendName: 'your friend',
      // Offline ContactCard surface — the primary way to add a friend. You swap
      // self-contained codes (each carries only public keys) instead of meeting
      // live on a relay, so it works even when one of you is offline.
      card: {
        title: 'Add a friend',
        description:
          'Swap codes with your friend — no waiting for a connection, and it works even if one of you is offline.',
        yourCodeHeading: 'Your code',
        yourCodeCaption:
          "Let your friend scan this, or send them a copy. It only holds your public keys, so it's safe to share anywhere.",
        qrAlt: 'QR code containing your StudyVis friend code',
        copyAriaLabel: 'Copy your friend code to clipboard',
        copyCta: 'Copy code',
        copiedCta: 'Copied',
        codeBuilding: 'Preparing your code…',
        codeError:
          "Couldn't prepare your code. Close and reopen this window to try again.",
        addHeading: "Add your friend's code",
        addBody: 'Scan their QR, or paste the code they sent you.',
        scanCta: 'Scan QR',
        pasteCta: 'Paste',
        addCta: 'Add',
        inputAriaLabel: "Your friend's code",
        scanHint: "Point your camera at the QR code on your friend's screen.",
        scanAria: 'Camera preview for scanning a friend code',
        notRecognized: "That isn't a StudyVis friend code.",
        cameraFailed:
          "Couldn't open the camera. Check its permission, or paste the code instead.",
        pasteFailed:
          "Couldn't read a code from the clipboard. Paste it into the box instead.",
        legacyLink: 'Friend on an older StudyVis? Use a pairing code',
      },
      // Confirm sheet shown after a friend's code is decoded — the safety-number
      // check is the man-in-the-middle defense on the remote (paste/link) path.
      importCard: {
        title: 'Add this friend?',
        body: (name: string) => `This code is for ${name}.`,
        idLabel: 'ID',
        fingerprintLabel: 'Safety number',
        fingerprintInstruction:
          'Check these digits match on both screens — read them aloud on a call or in person, not over the same chat that carried the code.',
        fingerprintConfirmLabel: 'These digits match on both screens',
        errorTitle: "Can't add this friend",
        addCta: 'Add friend',
        addedTitle: (name: string) => `Added ${name}.`,
        addedBody: 'Now send them your code so they can add you back.',
        fallbackName: 'your friend',
        selfError: "That's your own code — share it with a friend instead.",
        futureVersionError:
          'Update StudyVis to add this friend — their code uses a newer format.',
        corruptError:
          'This code is corrupt or unsupported. Ask your friend for a fresh one.',
        tamperError:
          'This code looks damaged or altered. Ask your friend to send it again.',
        savingError: "Couldn't save your new friend.",
        closeCta: 'Close',
      },
    },
    inbox: {
      senderFallback: 'A friend',
      inviteBody: (name: string) => `${name} invites you to study`,
      callBody: (name: string) => `${name} invites you to a call`,
      acceptAction: 'Accept',
      // #47 B1 — persistent pending-invite rows on the main view (invites
      // are valid 5 minutes; the toast alone was missable).
      pending: {
        listAriaLabel: 'Pending invites',
        expiresIn: (min: number) => `Expires in ${min} min`,
        dismissCta: 'Dismiss',
        dismissAriaLabel: (name: string) => `Dismiss the invite from ${name}`,
        acceptAriaLabel: (name: string) => `Accept the invite from ${name}`,
        expired: 'That invite expired. Ask your friend to invite you again.',
        friendUnavailable:
          'That invite is no longer available because the sender is no longer in your friends list.',
      },
    },
    inviteSent: (name: string) => `Invite sent to ${name}.`,
    // #47 C2 — sent but no signed delivery confirmation came back: an older
    // build, a slow answer, or a friend who never added you back (their
    // inbox silently drops envelopes from non-friends).
    inviteSentUnconfirmed: (name: string) =>
      `Invite sent to ${name} — no confirmation from their app yet. If nothing happens, make sure they've added you back.`,
    inviteSendErrorFallback: "Couldn't send the invite.",
    joinErrorFallback: "Couldn't join the session.",
    // F6 — this send found no WebRTC peer. A pending invite is retried when a
    // direct presence heartbeat proves the peer connection has recovered.
    inviteTimeout:
      "Couldn't deliver the invite yet. We'll retry if a direct connection forms while you keep this session open.",
    inviteLimitedConnection:
      "Your friend is online, but a direct connection isn't forming. On both devices, open Network settings, check Use a TURN relay and run the Connection test under Your own relays. Then fully restart StudyVis.",
    // F1/F6 — the relays themselves were unreachable, so this is the user's own
    // network, not an offline friend. No retry is queued (the relay would be
    // just as unreachable), so the copy points at the network, not the friend.
    inviteRelayError:
      "Couldn't reach the network to send the invite. Check your connection — see relay status in Settings → Network.",
    inviteWhileGuest: 'Only the host can invite others to this session.',
  },

  session: {
    footerHoldBefore: 'Hold ',
    footerHoldAfter: ' to talk.',
    mic: {
      on: 'Mic always on',
      off: 'Always-on mic',
      toggleShortcut: (shortcut: string) =>
        `Toggle always-on microphone (${shortcut})`,
      enabled: 'Always-on microphone on.',
      disabled: 'Always-on microphone off.',
    },
    holdToTalkCta: 'Hold to talk',
    talkingCta: 'Talking',
    holdToTalkAriaLabel: 'Hold to talk to everyone in the session',
    mainAriaLabel: 'Active session',
    // The word on the header button. Its accessible name says it opens them.
    header: { settings: 'Settings' },
    // #96 — the grid holds shared screens as well as people now, so the label
    // can no longer say "participants" and stay true.
    gridAriaLabel: 'Session participants and shared screens',
    mediaErrors: {
      denied: {
        title: 'Camera and mic access is blocked.',
        body: 'StudyVis needs your camera and microphone to share your study session. Allow access, then try again.',
      },
      notFound: {
        title: 'No camera or microphone found.',
        body: "We couldn't find a camera or microphone. Connect one, then try again.",
      },
      inUse: {
        title: 'Your camera or mic is busy.',
        body: 'Another app is using your camera or microphone. Close it, then try again.',
      },
      overconstrained: {
        title: "Your devices don't meet the requirements.",
        body: "Your camera or microphone doesn't support what this session needs. Try a different device, then try again.",
      },
      generic: {
        title: "We couldn't reach your camera or mic.",
        body: 'Something stopped StudyVis from using your camera and microphone. Try again.',
      },
      tryAgainCta: 'Try again',
      openSettingsCta: 'Open settings',
    },
    leaveCta: 'Leave',
    escLeaveHint: 'Press Esc again to leave.',
    // #47 A2 — mid-session invite (host only). Without it the first Invite
    // click locked the host into a 1:1 session; the 4-user mesh was
    // unreachable from the UI.
    invite: {
      cta: 'Invite',
      ctaAriaLabel: 'Invite a friend to this session',
      dialogTitle: 'Invite a friend',
      dialogDescription:
        'Online friends can join this session right away. Up to 4 people can study together.',
      emptyOnline: 'No friends online right now.',
      listAriaLabel: 'Online friends',
      rowCta: 'Invite',
      sendingLabel: 'Sending…',
      invitedLabel: 'Invited',
      rowInviteAriaLabel: (name: string) => `Invite ${name} to this session`,
      sendingAriaLabel: (name: string) => `Sending invite to ${name}`,
      invitedAriaLabel: (name: string) => `Invited ${name} to this session`,
    },
    // U2 — empty-peer waiting state (DESIGN-SYSTEM §10 empty-state: no
    // spinner, calm copy) shown alongside the self tile while alone.
    waiting: {
      // Never-had-peers: the most common first-session moment (you just
      // invited and are sitting alone).
      title: 'Waiting for your friend to join…',
      body: "Your session is live. They'll appear here as soon as they accept your invite.",
      // A friend participated earlier, but the local session is now continuing
      // solo indefinitely. Rejoins and newly invited friends use the same tile.
      soloTitle: 'Studying solo',
      soloBody:
        'Your session is still live. Keep studying; friends will appear here if they join or reconnect.',
    },
    peerFallback: (id: string) => `Peer ${id.slice(0, 6)}`,
    selfFallback: 'You',
    broadcasterSelf: 'you',
    broadcasterFallback: 'another peer',
    topicGate: {
      title: 'What are you working on?',
      description:
        'StudyVis shares this with the AI so it can tell when you drift off-topic. You can change it any time during the session.',
      placeholder: 'e.g. Calculus problem set 4',
      ariaLabel: 'Study topic',
      submitCta: 'Start studying',
    },
    audit: {
      panelHeading: 'Session log',
      empty: 'Events will appear here as people join, leave, and take breaks.',
    },
    // #47 B6 — quiet in-session text notes. Ephemeral by design: nothing is
    // recorded or persisted (PLAN §6 non-goal), notes die with the session.
    notes: {
      heading: 'Notes',
      empty:
        'Quiet notes and images for your friends. Shared content is kept only for this session. Downloaded images are saved where you choose.',
      placeholder: 'Type a note…',
      inputAriaLabel: 'Note to your session',
      sendAriaLabel: 'Send the note',
    },
    chat: {
      heading: 'Chat',
      group: 'Group',
      ai: 'StudyVis AI',
      addConversation: 'Add conversation',
      conversations: 'Conversations',
      directMessages: 'Direct messages',
      aiDescription: 'Private, local AI with context from this session.',
      aiDisabled: 'Enable AI features and select a model to use StudyVis AI.',
      aiEmpty: 'Ask StudyVis AI about your current study session.',
      aiPlaceholder: 'Message StudyVis AI…',
      aiInputAriaLabel: 'Message StudyVis AI',
      sendAiAriaLabel: 'Send message to StudyVis AI',
      aiUnavailable: 'The local AI is unavailable.',
      aiFailed: 'The local AI could not respond.',
      aiTimedOut: 'The local AI response timed out.',
      aiHttpStatus: (status: number) => `The local AI returned HTTP ${status}.`,
      thinking: 'Thinking…',
      you: 'You',
      dmEmpty: 'No direct messages yet.',
      dmPlaceholder: 'Write a direct message…',
      dmInputAriaLabel: (name: string) => `Direct message to ${name}`,
      sendDirectAriaLabel: (name: string) => `Send direct message to ${name}`,
      sendDirectFallbackAriaLabel: 'Send direct message',
      directMessageSendFailed: "Couldn't send the direct message.",
      peerUnavailable: 'This person is no longer in the session.',
      resize: 'Resize chat area',
      close: (name: string) => `Close ${name}`,
    },
    images: {
      attachImage: 'Send an image',
      openImage: (name: string) => `Open image from ${name}`,
      imageAlt: (name: string) => `Image sent by ${name}`,
      viewerTitle: (name: string) => `Image from ${name}`,
      zoomIn: 'Zoom in',
      zoomOut: 'Zoom out',
      resetZoom: 'Reset zoom',
      download: 'Download image',
      downloaded: 'Image saved.',
      downloadFailed: "Couldn't save the image.",
      unsupportedType: 'Choose a JPEG, PNG, WebP, or GIF image.',
      tooLarge: 'Images must be 5 MB or smaller.',
      invalidImage: "That file couldn't be read as an image.",
      sendFailed: "Couldn't send the image.",
    },
    focusStates: {
      focused: 'On task',
      warning: 'Self-warning',
      alerted: 'Off task',
      online: 'Online',
      offline: 'Offline',
      onBreak: 'On break',
      // F4 — WebRTC connection states surfaced on peer tiles so a mid-ICE
      // handshake or a failed connection no longer reads as a frozen offline
      // tile.
      connecting: 'Connecting…',
      failed: 'Connection failed',
      // #264 — the peer's transport dropped without them leaving. The tile is
      // held for a grace window while the connection re-forms.
      reconnecting: 'Reconnecting…',
    },
    badges: {
      selfWarningAriaLabel: 'Self-warning',
      selfWarningTitle: 'Heads up, looking off-task.',
      selfWarningDismissAriaLabel: 'Dismiss off-task warning',
      breakAriaLabel: 'Break countdown',
      breakTitle: 'On a break',
      breakRemaining: (label: string) => `${label} remaining`,
    },
    aiStatus: {
      off: 'AI off',
      // I83 — AI is on but has no model to run. Deliberately not "AI off":
      // that wording sent the #92 reporter looking at the wrong setting.
      unconfigured: 'AI needs a model',
      active: 'AI watching',
      paused: 'AI paused',
      error: 'AI error',
      openSettingsAriaLabel: (status: string) => `${status}. Open AI settings`,
    },
    elapsed: {
      label: 'Elapsed',
      ariaLabel: (time: string) => `Time elapsed ${time}`,
    },
    audio: {
      systemDefault: 'System default',
      micAriaLabel: (label: string) => `Microphone, currently ${label}`,
      menuLabel: 'Microphone',
      empty: 'No microphones detected',
    },
    // S3 — local camera on/off control + the explicit peer presentation when
    // someone has their camera off (a paused tile, never a frozen frame).
    camera: {
      // Constant toggle label — pairs with aria-pressed so screen readers
      // announce "Camera, pressed/not pressed" rather than double-encoding the
      // state ("Turn camera on, pressed").
      toggleAriaLabel: 'Camera',
      offTileLabel: 'Camera off',
      // #515 — a friend is pairing or reconnecting their browser companion.
      companionTileLabel: `Connecting browser companion${ELLIPSIS}`,
    },
    // V2-P6 — the strip across the top of an off-task tile: the lead, then the
    // AI's own words for why.
    offTaskNoteAriaLabel: 'Off-task reasoning',
    offTaskNoteLead: 'Off task.',
    // #96 — screen sharing. Everyone in the session can publish their screen
    // alongside their camera; the tiles below sit in the same grid.
    screenShare: {
      // Constant toggle label paired with aria-pressed, matching the camera
      // control above rather than double-encoding state in the label.
      toggleAriaLabel: 'Share screen',
      startCta: 'Share',
      stopCta: 'Stop sharing',
      selfTileName: 'Your screen',
      peerTileName: (name: string) => `${name}'s screen`,
      expandAriaLabel: (name: string) => `View ${name} in fullscreen`,
      startedToast: "You're sharing your screen.",
      stoppedToast: 'You stopped sharing your screen.',
      entireScreenRequiredToast:
        "Try again and choose Entire Screen in the Windows picker. StudyVis won't share a single window or app.",
      entireScreenUnverifiedToast:
        "StudyVis couldn't verify that you chose Entire Screen, so sharing didn't start. Update Microsoft Edge WebView2, then try again.",
      // NotAllowedError covers both "you dismissed the picker" and "the OS has
      // not granted screen recording", and the two are indistinguishable from
      // the rejection — so the copy has to hold for either.
      blockedToast:
        "Screen sharing didn't start. If you didn't cancel it, allow StudyVis under Screen Recording, then try again.",
      failedToast: "Couldn't start screen sharing.",
      openSettingsCta: 'Open settings',
    },
    // S4 — audio output device picker + per-peer volume.
    output: {
      menuLabel: 'Speaker',
      ariaLabel: (label: string) => `Speaker, currently ${label}`,
      systemDefault: 'System default',
      empty: 'No speakers detected',
      volumeAriaLabel: (name: string) => `Volume for ${name}`,
    },
    errors: {
      leaveFailedFallback: "Couldn't leave the session.",
      savePending:
        "Couldn't confirm that your session was saved. Retry saving in Settings → Identity before starting another session or restoring a different identity.",
      switchMicFailedFallback: "Couldn't switch microphone.",
      requestAccessFallback: "Couldn't request access.",
      // #47 B2 — toast action that opens the in-session settings overlay at
      // the AI category (the copy above names it; the button honors it).
      openSettingsAction: 'Open settings',
      pickModel: 'Pick a model in Settings → AI.',
      // I83 — the model store's own read failed (a locked or corrupt
      // models.json), which is indistinguishable from "no model picked" to
      // every other surface but needs different advice: nothing is wrong with
      // the user's choice, the list just couldn't be loaded.
      modelListUnreadable:
        "Your AI model list couldn't be read, so AI sat out this session. Open Settings → AI to try again.",
      modelFilesMissing:
        'Model files are missing. Re-download them in Settings → AI.',
      aiFailedToStart: 'AI failed to start.',
      aiFailedToStartDetail: (detail: string) =>
        `AI failed to start: ${detail}.`,
      // I73 — engine missing with auto-install off: a setup state, not a
      // crash. Calm copy, no scary detail string.
      engineNotInstalled:
        "The AI engine isn't installed. Install it in Settings → AI.",
      aiCaptureError: (message: string) => `AI capture error: ${message}.`,
      aiCrashed: 'AI model crashed. Restart it in Settings → AI.',
      aiCrashedDetail: (lastError: string) =>
        `AI model crashed (${lastError}). Restart it in Settings → AI.`,
      aiPausedForBattery: (percent: number) =>
        `AI paused to save battery (${percent}%). Plug in or charge above 20% to resume.`,
      aiResumed: 'AI resumed.',
      // A6 — one-shot notice when the cadence backoff engages, from either
      // arm: the model running slower than measured, or (#269) a check that
      // left the app itself unscheduled for seconds. Checks are spaced out to
      // give the machine room either way.
      aiSlowedDown:
        'Checks are running slower than usual, so StudyVis is spacing them out to ease the load on your machine.',
      // I82 — the AI loop has gone a sustained stretch without a single
      // reading. Keys match `SampleBlockReason` in features/ai/sampleLoop.ts;
      // the toast copy names the blocker, the log copy is the short "why"
      // that rides on the session-log row.
      aiNoReading: {
        engine_warming:
          "AI hasn't managed a check yet — the engine is still starting up.",
        inference_timeout:
          'AI checks are timing out on this machine. A smaller model in Settings → AI will keep up better.',
        inference_failed:
          'The AI model is loaded but rejecting checks. Re-download it in Settings → AI — its vision files may be incomplete.',
        capture_failing:
          "AI can't read your camera or screen, so it isn't checking in.",
        camera_missing: "AI has no camera frame to check, so it's not running.",
        screen_lost: "Screen capture stopped, so AI isn't checking in.",
      },
      aiNoReadingLog: {
        engine_warming: 'the AI engine was still starting up',
        inference_timeout: 'the model took too long to answer',
        inference_failed: 'the model request kept failing',
        capture_failing: 'the camera or screen snapshot kept failing',
        camera_missing: 'there was no camera frame to check',
        screen_lost: 'screen capture had stopped',
      },
      aiReadingsResumed: 'AI is checking in again.',
    },
    full: 'This session is full (4 friends max).',
    // N4 — quit-during-session confirm. Fired when the user tries to quit
    // (window close with minimize-to-tray off, tray Quit, macOS Cmd+Q) while
    // a session is live. The quit was already prevented by Rust; confirm
    // invokes app_quit(), cancel just closes.
    quitConfirm: {
      title: 'Leave your session and quit?',
      body: "You're in a live session. Quitting drops you from the call, and anyone else can keep studying. We'll offer to put you back in next time you open StudyVis.",
      hostBody:
        "You're hosting a live session. Quitting drops you from the call, and anyone else can keep studying. You won't be able to rejoin this session after reopening StudyVis.",
      cancelCta: 'Stay',
      confirmCta: 'Leave and quit',
    },
    // #225 — the full-screen prompt on the next launch after StudyVis closed
    // during a session. Shown before the dashboard, and only ever with the
    // user's own choice: nothing rejoins on its own.
    interrupted: {
      ariaLabel: 'Interrupted session',
      eyebrow: 'Session left open',
      heading: 'Pick up where you left off',
      body: 'StudyVis closed while you were in a session.',
      startedJustNow: 'It started a few moments ago.',
      startedMinutesAgo: (minutes: number) =>
        `It started ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago.`,
      startedHoursAgo: (hours: number) =>
        `It started about ${hours} ${hours === 1 ? 'hour' : 'hours'} ago.`,
      // Shown with either choice, so it is always in view.
      footnote: 'Either way, the time you already studied is saved.',
      rejoinCta: 'Rejoin session',
      rejoinHelp:
        'If anyone is still in the room, rejoining puts you straight back with them.',
      endCta: 'End session',
      endHelp:
        "You go to your friends list and can't rejoin this session without a new invite.",
      rejoining: 'Rejoining…',
      rejoinError: "Couldn't rejoin that session.",
    },
  },

  pomodoro: {
    label: 'Pomodoro',
    phaseLabels: {
      'work-25': 'Focus',
      'rest-5': 'Break',
      'work-50': 'Focus',
      'rest-10': 'Break',
      'work-custom': 'Focus',
      'rest-custom': 'Break',
    },
    triggerAriaLabel: (phaseLabel: string, time: string) =>
      `Pomodoro ${phaseLabel} ${time}`,
    triggerIdleAriaLabel: 'Open Pomodoro menu',
    controlsAriaLabel: 'Pomodoro controls',
    activeTitle: (phaseLabel: string, preset: string) =>
      `${phaseLabel} · ${preset}`,
    drivingSelf: "You're driving the timer.",
    drivenBy: (name: string) => `Driven by ${name}.`,
    stopCta: 'Stop Pomodoro',
    startTitle: 'Start a Pomodoro',
    presetLegend: 'Preset',
    presets: {
      '25/5': {
        label: '25 / 5',
        hint: '25-minute focus, 5-minute break',
      },
      '50/10': {
        label: '50 / 10',
        hint: '50-minute focus, 10-minute break',
      },
      custom: {
        label: 'Custom',
        hint: 'Pick your own focus and break lengths',
      },
    },
    custom: {
      workLabel: 'Focus (min)',
      restLabel: 'Break (min)',
      workAriaLabel: 'Custom focus length in minutes',
      restAriaLabel: 'Custom break length in minutes',
      bounds: (
        workMin: number,
        workMax: number,
        restMin: number,
        restMax: number
      ) => `Focus ${workMin}–${workMax} min · break ${restMin}–${restMax} min`,
    },
    startCta: 'Start',
  },

  report: {
    notFound: 'Session not found.',
    loadErrorFallback: "Couldn't load the report.",
    // #47 B3 / #190 — shown briefly after an eligible local-user ending.
    rejoinCta: 'Rejoin session',
    // #47 D5 — calm data-quality caveat when a material share of AI checks
    // couldn't be read (see sampleQualitySummary): the focused-time % above
    // it was computed over fewer checks than the session ran.
    dataQuality: (skipped: number, total: number) =>
      `${skipped} of ${total} AI checks couldn't be read and don't count toward focused time.`,
    loading: `Loading report${ELLIPSIS}`,
    ariaLabel: 'Session report',
    eyebrow: 'Session report',
    summaryPrefix: 'Studied for ',
    summaryMinutes: (n: number) => `${n} min`,
    summaryUnknownDuration: 'unknown duration',
    summaryMiddle: ' · Focused-time ',
    withPeople: (names: string) => `With ${names}`,
    figures: {
      studied: 'Studied',
      min: 'min',
      unknown: 'Unknown',
      focused: 'Focused time',
    },
    score: {
      label: 'Focus score',
      outOf: '/ 100',
      ariaLabel: (label: string, score: number) =>
        `${label}: ${score} out of 100`,
    },
    privacy:
      'Reports stay on this device. Friends never see your score breakdown unless you share it.',
    identityUnavailable:
      'This session predates identity tracking, so local-only analysis cannot be reconstructed.',
    sections: {
      topic: {
        heading: 'Topic',
        empty: 'No topic recorded.',
        columns: { topic: 'Topic', when: 'When' },
      },
      timeline: {
        heading: 'Timeline',
        empty: 'No events were recorded.',
        columns: { when: 'When', what: 'What happened', score: 'Score' },
      },
      distractions: {
        heading: 'Top distractions',
        columns: { what: 'Distraction', times: 'Times', points: 'Points lost' },
        empty: 'No distractions detected. Nice work.',
        // I83 — the same section when nothing was measured. "Nice work" is
        // earned praise for a session the AI watched and found clean; on a
        // session it never watched it was a fabricated all-clear, and it read
        // as one right beside a score card admitting no score was recorded.
        emptyNoChecks: 'No AI checks ran, so nothing was measured here.',
        // Distinct from emptyNoChecks: checks DID run, so "No AI checks ran"
        // would be false. None of them could be read, so nothing was measured
        // and the praise is still unearned.
        emptyNoReadableChecks:
          'AI checks ran but none could be read, so nothing was measured here.',
      },
      breaks: {
        heading: 'Breaks',
        empty: 'No breaks were taken.',
        columns: { who: 'Who', count: 'Breaks', total: 'Total time' },
        count: (n: number) => `${n} ${n === 1 ? 'break' : 'breaks'}`,
      },
      // #236 — the written account of the session, produced after it ended by
      // the same local model that watched it. Distinct from `timeline` above,
      // which lists signed audit events; this one narrates what the AI saw
      // between them.
      written: {
        heading: 'Minute by minute',
        help: 'Written on this device after the session, from the AI checks it recorded. Times are counted from the start of the session.',
        loading: 'Writing up this session…',
        // Only known zero-check sessions may claim there were no checks.
        empty:
          'No AI checks were recorded for this session, so there is nothing to write up.',
        unavailable:
          'AI checks were recorded, but a written account is not available for this session.',
        unknown: 'A written account is not available for this session.',
        // The journal exists but the user has since turned AI off, so the
        // model cannot be asked to narrate it.
        aiOff:
          'Turn AI back on in Settings → AI to have this session written up.',
        // I103 — the other half of the same feature. Recording is off, so this
        // session's checks are on disk but nothing new will be written from
        // them. Distinct from `aiOff` because the setting to change differs.
        writeUpsOff:
          'Turn "Write up my sessions" back on in Settings → AI to have this session written up.',
        sessionActive:
          'The AI is busy watching your current session. This can be written up once that session ends.',
        failed: "Couldn't write up this session.",
        rewriteCta: 'Write it up again',
        truncated:
          'This session ran long enough to fill its check log, so the account below covers only the part that was recorded.',
        incomplete:
          'This account is incomplete. It includes only the saved checks that could be read.',
        // Honest labelling of where the entries came from. A model that could
        // not be reached still yields a real account — assembled from the raw
        // checks rather than written — and the report must not imply otherwise.
        sourceNote: {
          mixed:
            'Some stretches below are the raw AI checks; the model did not write those up.',
          observations:
            'The model did not write this up. These entries are the raw AI checks, grouped by time.',
        },
        rangeSingle: (startMin: number) => `${startMin} min`,
        rangeSpan: (startMin: number, endMin: number) =>
          `${startMin}–${endMin} min`,
        rangeAriaLabel: (startMin: number, endMin: number) =>
          `Minute ${startMin} to ${endMin}`,
        // The deterministic per-window digest — both what the model is shown
        // and what a window it failed to narrate falls back to.
        digest: {
          focused: (notes: string) =>
            notes ? `On task — ${notes}` : 'On task.',
          distracted: (offTask: number, total: number, notes: string) =>
            notes
              ? `${offTask} of ${total} checks off task — ${notes}`
              : `${offTask} of ${total} checks off task.`,
          unreadable: 'Checks ran but none could be read.',
        },
      },
    },
    studiedFallback: 'Studied',
    studiedWithTopic: (topic: string) => `Studied ${topic}`,
    detailsFallback: 'Session details',
    error: "Couldn't load the report.",
    scoreLine: (n: number) => `Score: ${n}/100`,
    // R1 — unscored session: no gauge, no fabricated 100. Score is null both
    // when AI was off AND when AI ran but no sample was ever confident, so the
    // copy stays cause-neutral rather than asserting "AI was off".
    noScore: {
      heading: 'No focus score',
      body: 'No focus score was recorded for this session.',
      copyLine: 'Score: not recorded',
      // I83 — R1 kept this copy cause-neutral because the sessions row held no
      // way to tell the causes apart. The 004 migration records `ai_enabled`,
      // so two of the three cases can now be named honestly. `body` above
      // stays the wording for rows that predate it.
      bodyOff: 'AI focus detection was off for this session.',
      bodyNoChecks:
        'AI was on but never ran a check, so nothing was measured. Check Settings → AI.',
      bodyNoConfident:
        'AI ran, but no check could be read clearly, so nothing was measured.',
      copyLineOff: 'Score: not recorded (AI off)',
      copyLineNoChecks: 'Score: not recorded (AI ran no checks)',
      copyLineNoConfident: 'Score: not recorded (no readable AI checks)',
    },
    keepCopy: 'Keep a copy',
    copyCta: 'Copy report',
    copyAriaLabel: 'Copy session report to clipboard',
    timelineResizeAriaLabel: 'Resize report timeline',
    export: {
      saveCta: 'Save as…',
      saveAriaLabel: 'Save session report to a file',
      auditCta: 'Audit log (JSON)',
      auditAriaLabel: 'Save raw audit log for this session as JSON',
      reportFilterName: 'Markdown',
      auditFilterName: 'JSON',
      savedToast: 'Report saved.',
      auditSavedToast: 'Audit log saved.',
      errorToast: "Couldn't save the file.",
    },
  },

  audit: {
    kindLabels: {
      joined: 'joined',
      left: 'left',
      paused_break: 'took a break',
      resumed: 'returned',
      pomodoro_start: 'started a Pomodoro',
      pomodoro_end: 'stopped the Pomodoro',
      ai_warning: 'got a self-warning',
      ai_alert: 'looking off-task',
      ai_stalled: "couldn't be checked by AI",
      ai_resumed: 'could be checked by AI again',
      topic_set: 'set the topic',
      topic_change: 'changed topic',
      break_request: 'asked for a break',
      break_approved: 'took a break',
      break_denied: 'break was denied',
    } satisfies Record<AuditEventKind, string>,
  },

  settings: {
    // The dialogue box under the rows, before the cursor is on one.
    dialogueIdle: 'Point at a row to find out more.',
    dialogueIdleStats: 'Point at a number or a chart to find out more.',
    layoutAriaLabel: 'Settings',
    openAriaLabel: 'Open settings',
    closeAriaLabel: 'Close settings',
    heading: 'Settings',
    fallbackLabel: 'Settings',
    sectionAriaLabel: (category: string) => `${category} settings`,
    navAriaLabel: 'Settings categories',
    navGroups: {
      you: 'You',
      study: 'Study',
      app: 'App',
      system: 'System',
    },
    nav: {
      identity: 'Identity',
      friends: 'Friends',
      sessions: 'Sessions',
      stats: 'Stats',
      appearance: 'Appearance',
      notifications: 'Notifications',
      shortcuts: 'Shortcuts',
      ai: 'AI',
      network: 'Network',
      advanced: 'Advanced',
      about: 'About',
    },
    search: {
      placeholder: 'Search settings',
      ariaLabel: 'Search settings',
      clearAriaLabel: 'Clear search',
      noResults: 'No settings match.',
      resultCount: (n: number) =>
        n === 1 ? '1 setting matches' : `${n} settings match`,
    },
    // Extra terms the nav search matches beyond each pane's label + group, so
    // a setting is findable by the concept it owns rather than the pane name.
    // Keyed by SettingsCategoryId; kept here with the other settings copy.
    searchKeywords: {
      identity: [
        'name',
        'display name',
        'public key',
        'recovery phrase',
        'friends backup',
        'restore',
      ],
      friends: [
        'manage',
        'remove',
        'pair',
        'safety number',
        'verify',
        'public key',
        'online',
        'last seen',
        'study time',
      ],
      sessions: ['history', 'past', 'report', 'review', 'delete'],
      stats: [
        'statistics',
        'dashboard',
        'streak',
        'focus',
        'partners',
        'insights',
        'export',
        'csv',
      ],
      appearance: [
        'theme',
        'dark',
        'light',
        'mode',
        'reduce motion',
        'window',
        'size',
        'position',
        'chrome',
        'title bar',
      ],
      notifications: [
        'invite',
        'pomodoro',
        'sound',
        'friend online',
        'alerts',
        'tray',
        'minimize',
      ],
      shortcuts: [
        'microphone',
        'always-on',
        'hot mic',
        'keybindings',
        'push to talk',
        'ptt',
        'accelerator',
        'hotkey',
      ],
      ai: [
        'focus detection',
        'model',
        'engine',
        'llama',
        'threshold',
        'warning',
        'alert',
        'confidence',
        'sample interval',
        'on-device',
        'capture displays',
        'multi-monitor',
        'screens',
      ],
      network: ['relay', 'turn', 'signaling', 'connection', 'diagnostics'],
      advanced: [
        'debug log',
        'log',
        'diagnostics',
        'autostart',
        'launch at login',
        'startup',
        'data folder',
        'replay onboarding',
        'clear history',
        'share log',
      ],
      about: [
        'version',
        'license',
        'github',
        'releases',
        'update',
        'auto-update',
        'automatic updates',
      ],
    },

    identity: {
      heading: 'Identity',
      displayName: {
        label: 'Display name',
        help: 'Friends see this name on your tile. You can change it any time.',
        placeholder: 'Your name',
        ariaLabel: 'Display name',
        saveCta: 'Save',
        savedToast: 'Name saved.',
        saveError: "Couldn't save your name.",
      },
      publicKey: {
        label: 'Public key',
        note: 'Safe to share.',
        help: "Friends recognize you by this key and your name. It's a pseudonym.",
        copyAriaLabel: 'Copy public key',
      },
      recoveryHeading: 'Recovery',
      recoveryPhrase: {
        sessionHelp:
          'You can restore the same identity during a session. To restore a different one, leave and save this session first.',
        leaveCta: 'Leave and save session',
        retrySaveCta: 'Retry saving session',
        savePendingHelp:
          'The session ended, but saving it has not been confirmed. Retry saving before restoring a different identity.',

        label: 'Recovery phrase',
        // D4 — honest copy: the 24 words are never persisted, so they cannot
        // be re-shown here and lost words are unrecoverable by design.
        // Replacement semantics live in the Restore flow.
        note: "Your 24 words were shown once, during setup, and never saved. Keep them safe. If you lose them, you'd start fresh and pair with your friends again.",
        help: 'Swaps this identity for another one, using its own 24 words.',
        restoreCta: 'Restore a different identity',
      },
      // D3 — local friends-list backup/restore, encrypted to your own key.
      // Pairs with the 24-word recovery, which restores only the keypair.
      friendsBackup: {
        label: 'Friends backup',
        note: 'Your 24 words restore your identity, but not your friends list. The backup is encrypted, and only this identity can open it.',
        help: 'Saves your friends list to a file, or brings one back. Keep the file with your 24 words.',
        // Aria labels start with the visible button text (WCAG 2.5.3
        // label-in-name) so voice-control users can target them by what
        // they read.
        exportCta: 'Export',
        exportAriaLabel: 'Export friends to an encrypted backup file',
        importCta: 'Import',
        importAriaLabel: 'Import friends from a backup file',
        fileFilterName: 'StudyVis friends backup',
        exportDefaultName: 'studyvis-friends',
        exportedToast: (count: number) =>
          count === 1
            ? 'Saved 1 friend to your backup.'
            : `Saved ${count} friends to your backup.`,
        exportEmptyToast: 'No friends yet — nothing to back up.',
        exportErrorFallback: "Couldn't save your friends backup.",
        importedToast: (imported: number, updated: number) => {
          const added =
            imported === 1 ? '1 friend added' : `${imported} friends added`
          const refreshed = updated === 1 ? '1 updated' : `${updated} updated`
          return `Imported: ${added}, ${refreshed}.`
        },
        importDifferentIdentity:
          'That backup belongs to a different identity, so it stays encrypted. Use the backup you made with these 24 words.',
        importErrorFallback: "Couldn't import that friends backup.",
      },
    },

    friends: {
      heading: 'Friends',
      emptyLabel: 'No friends yet',
      emptyHelp: 'Pair with a friend from the main view to see them here.',
      columns: {
        name: 'Name',
        status: 'Status',
        studied: 'Studied together',
        actions: 'Actions',
      },
      rowHelp: (name: string) =>
        `Open Details to check that this is really ${name}. The safety number, their public key and the day you paired are in there.`,
      removeAriaLabel: (name: string) => `Remove ${name}`,
      removeCta: 'Remove',
      confirm: {
        title: 'Remove this friend?',
        body: (name: string) =>
          `${name} will be removed from your friends list. To study together again you'll need to pair from scratch.`,
        cancelCta: 'Cancel',
        confirmCta: 'Remove',
      },
      removedToast: (name: string) => `Removed ${name}.`,
      removeErrorFallback: "Couldn't remove that friend.",
      defaultFriendName: 'your friend',
      defaultFriendDisplay: 'This friend',
      // Per-friend detail panel. Everything here is derived on the device from
      // the friends row, the live presence map, and local session history —
      // nothing new is stored and nothing is fetched.
      detail: {
        toggleCta: 'Details',
        showAriaLabel: (name: string) => `Show details for ${name}`,
        hideAriaLabel: (name: string) => `Hide details for ${name}`,
        safetyNumberLabel: 'Safety number',
        // A security check only works if people know how to do it, so the
        // steps stay in view and only the reason goes to the dialogue box.
        safetyNumberNote:
          'Read these digits aloud on a call or in person. Matching on both screens means no one has swapped keys on you since you paired.',
        safetyNumberHelp: (name: string) =>
          `You and ${name} see the same digits, as long as no one swapped your keys.`,
        safetyNumberPending: 'Loading your identity…',
        safetyNumberCopyAriaLabel: (name: string) =>
          `Copy the safety number for ${name}`,
        publicKeyLabel: 'Public key',
        publicKeyNote: 'Safe to share.',
        publicKeyHelp: "Your friend's identity key.",
        publicKeyCopyAriaLabel: (name: string) =>
          `Copy the public key for ${name}`,
        addedLabel: 'Added',
        addedHelp: 'The day the two of you paired.',
        addedUnknown: 'Unknown',
        studiedNone: 'No sessions yet',
        studiedUnknown: '—',
        // Under the time. Minutes are each session's full length, counted for
        // every friend who was in it — not split between them.
        studiedSessions: (n: number) =>
          `${n} ${n === 1 ? 'session' : 'sessions'}`,
        durationMinutes: (n: number) => `${n} min`,
        durationHours: (h: number, m: number) =>
          m === 0 ? `${h} h` : `${h} h ${m} min`,
        studiedLoading: 'Reading your session history…',
        studiedError: "Couldn't read your session history.",
        lastTogetherLabel: 'Last together',
        lastTogetherHelp: 'The last session you were both in.',
      },
    },

    sessions: {
      heading: 'Sessions',
      loadErrorLabel: "Couldn't load session history.",
      loadErrorRowHelp:
        'Retry reads your saved sessions from this computer again.',
      loadErrorHelp:
        'Something went wrong reading your local data. Retrying usually fixes it; restarting StudyVis helps if it keeps happening.',
      emptyLabel: 'No sessions yet',
      emptyHelp: 'Finish a session to see its report here.',
      loadingAriaLabel: 'Loading sessions',
      missing: '—',
      columns: {
        when: 'When',
        topic: 'Topic',
        length: 'Length',
        score: 'Focus',
        actions: 'Actions',
      },
      // The dialogue box while the cursor is on a session.
      rowHelp: 'Open the report to see how this session went.',
      rowStarted: (when: string) => `It started on ${when}.`,
      when: {
        justNow: 'Just now',
        minutesAgo: (n: number) => `${n} min ago`,
        hoursAgo: (n: number) => `${n} ${n === 1 ? 'hour' : 'hours'} ago`,
      },
      meta: {
        solo: 'Solo',
        oneFriend: '1 friend',
        manyFriends: (n: number) => `${n} friends`,
        minutes: (n: number) => `${n} min`,
        hours: (h: number, m: number) =>
          m === 0 ? `${h} h` : `${h} h ${m} min`,
        score: (n: number) => `${n} / 100`,
        unknown: 'Details unavailable',
        // I83 — Settings → Sessions is the second place a user looks for a
        // missing score, and a row with no score used to be indistinguishable
        // from one where AI was off. Only rendered when the row actually
        // recorded that AI was on (ai_enabled === 1), never inferred.
        notMeasured: 'Not measured',
      },
      review: {
        cta: 'View report',
        ariaLabel: (ordinal: number, when: string) =>
          `View report for session ${ordinal} from ${when}`,
        backCta: 'Back to sessions',
      },
      // R4 — per-session delete behind an AlertDialog confirm, mirroring the
      // Friends remove pattern. Deleting removes the session row and its
      // audit events; stats/report read SQLite, so the change flows through.
      delete: {
        cleanupIncomplete:
          'The session was removed, but its local check log could not be deleted. Check folder access, then retry. You can also retry later using Advanced → Clear history.',
        retryCleanup: 'Retry cleanup',
        cta: 'Delete',
        ariaLabel: (ordinal: number, when: string) =>
          `Delete session ${ordinal} from ${when}`,
        confirmTitle: 'Delete this session?',
        confirmBody:
          "This removes the session and its focus history from this device. It can't be undone.",
        confirmCta: 'Delete',
        cancelCta: 'Cancel',
        deletedToast: 'Session deleted.',
        errorFallback: "Couldn't delete the session.",
      },
    },

    appearance: {
      heading: 'Appearance',
      theme: {
        label: 'Theme',
        help: 'Changes how all of StudyVis looks, right away. Match system follows your computer.',
        ariaLabel: 'Theme',
        options: {
          dark: 'Dark',
          light: 'Light',
          auto: 'Match system',
        },
      },
      windowStyle: {
        label: 'Window style',
        helpRelaunchOnly: 'Changes the next time StudyVis starts.',
        helpRelaunchAndDescribe:
          "Custom swaps your computer's title bar for our own. It changes the next time StudyVis starts.",
        ariaLabel: 'Window style',
        options: {
          system: 'System',
          custom: 'Custom',
        },
        relaunchCta: 'Relaunch now',
        // I111 — restarting mid-session skips the leave handler, so the
        // session would be lost whole. Say that rather than failing quietly.
        relaunchDuringSession:
          'Leave your study session first — relaunching now would end it without saving it.',
        relaunchFailed: "Couldn't relaunch StudyVis.",
      },
      reduceMotion: {
        label: 'Reduce motion',
        help: 'Takes the movement out of menus, meters and pop-ups. If your computer already asks for less motion, StudyVis follows it.',
        ariaLabel: 'Reduce motion',
      },
      window: {
        heading: 'Window',
        remember: {
          label: 'Remember size and position',
          help: 'Opens the window where you left it, at the same size.',
          ariaLabel: 'Remember window size and position',
        },
        reset: {
          label: 'Window size',
          help: 'Goes back to the default size, centered on your screen.',
          resetCta: 'Reset',
          // Starts with the visible button text (WCAG 2.5.3 label-in-name).
          resetAriaLabel: 'Reset window size and position',
          resetToast: 'Window size reset.',
          resetError: "Couldn't reset the window size.",
        },
      },
    },

    notifications: {
      heading: 'Notifications',
      // #47 B7 — surface the OS-level permission so denied-but-toggled-on
      // stops being an invisible dead end (all three send paths silently
      // drop when the system permission is denied, and macOS never
      // re-prompts after a hard denial).
      systemPermission: {
        checkingAriaLabel: 'Checking notification permission',
        label: 'System permission',
        grantedHelp: 'Your system is allowing StudyVis notifications.',
        grantedBadge: 'Allowed',
        deniedHelp:
          "Your system is blocking StudyVis, so none of these alerts will appear, even when they're on.",
        // The row's explanation while it is blocked. The consequence above
        // stays in view.
        deniedAction:
          'Opens your system settings, where you can allow StudyVis. If your system has never asked, Request permission may be enough.',
        requestCta: 'Request permission',
        openSettingsCta: 'Open system settings',
        stillDenied:
          'Still blocked. Allow StudyVis under your system notification settings, then come back.',
        openErrorFallback: "Couldn't open your system's notification settings.",
      },
      invites: {
        label: 'Friend invites',
        help: 'Your computer tells you when a friend invites you to study. StudyVis shows the invite in its own window either way.',
        ariaLabel: 'Incoming invite notifications',
      },
      tray: {
        label: 'Close to tray',
        help: 'Closing the window keeps StudyVis in the tray, so friends can still reach you. When this is off, closing the window quits the app.',
        ariaLabel: 'Minimize to tray on close',
      },
      pomodoroHeading: 'Pomodoro',
      // N2 — opt-out: ON by default. The boundary is invisible when the
      // window is minimized to the tray, so this is the most-wanted nudge.
      pomodoro: {
        label: 'Break reminders',
        help: "Your computer tells you when your focus block turns into a break, and back. It stays quiet while you're looking at the timer.",
        ariaLabel: 'Pomodoro break notifications',
      },
      // N6 — opt-in: OFF by default (the calm default IS the accommodation;
      // no extra reduced-motion gate needed since nothing plays unless asked).
      pomodoroSound: {
        label: 'Chime',
        help: 'Plays a short, quiet sound when your focus block turns into a break, and back.',
        ariaLabel: 'Pomodoro chime',
      },
      // N3 — opt-in: OFF by default. Honest about the ~60s presence latency.
      friendOnline: {
        label: 'Friend comes online',
        help: 'Your computer tells you when a friend comes online, a good moment to invite them. It can be up to a minute late.',
        ariaLabel: 'Friend-online notifications',
      },
    },

    shortcuts: {
      heading: 'Shortcuts',
      micToggle: {
        label: 'Always-on microphone',
        help: 'Keeps your microphone on without holding push to talk. Press it again to turn it off.',
      },
      pttFriends: {
        label: 'Push to talk',
        help: 'Hold it to turn on your microphone for everyone in the session.',
      },
      pttAi: {
        label: 'Talk to AI',
        help: "Opens the AI dialog over whatever you're doing, even outside StudyVis.",
        // Linux only, beside the button it points at.
        helpLinux:
          "Opens the AI dialog over whatever you're doing, even outside StudyVis. That works on X11. On Wayland you may need the button below.",
        offNote: 'Works when AI features are on.',
        fallbackLabel: 'Wayland fallback',
        fallbackHelp:
          "Opens the AI dialog from here. Use it when the shortcut can't reach StudyVis over a native Wayland app.",
        fallbackCta: 'Open AI dialog',
        fallbackError: (message: string) =>
          `Couldn't open the AI dialog: ${message}`,
      },
      reset: {
        label: 'Reset to defaults',
        help: 'Puts every shortcut back to its original keys.',
        cta: 'Reset',
        resetError: (message: string) => `Couldn't reset shortcuts: ${message}`,
      },
    },

    ai: {
      heading: 'AI',
      // The pane's privacy statement, as facts that stay in view. "None of
      // that" is scoped to captures (PR-88 review): model + engine downloads
      // DO fetch from Hugging Face / GitHub, so the last fact says so.
      facts: {
        ariaLabel: 'What the AI sees and sends',
        rows: [
          { label: 'Looks at', value: 'Only your camera and screen.' },
          {
            label: 'Runs on',
            value: 'This computer. The pictures never leave it.',
          },
          {
            label: 'Friends see',
            value: "A flag and the AI's short reason. Never a picture.",
          },
          {
            label: 'Downloads',
            value: 'Model and engine files. Nothing about you is sent.',
          },
        ],
      },
      headings: {
        checks: 'How strict it is',
        records: 'What it sees and keeps',
        engine: 'Engine',
      },
      // D5 — canonical screen-recording indicator note: the OS indicator
      // stays lit while sampling, and macOS grant/revoke lives in System
      // Settings. Rendered only while the AI gate is on.
      screenIndicatorNote:
        "While the AI is checking, your computer's screen-recording indicator stays on for the whole session. That's expected, and it turns off when you leave. On macOS, you can only give or take back access in System Settings → Privacy & Security → Screen Recording. StudyVis can open it for you.",
      enable: {
        label: 'Enable AI features',
        checkingHelp:
          'AI is paused while this computer’s engine support is checked.',
        supportCheckFailedHelp:
          'AI is off because engine support could not be checked. Close and reopen Settings to try again. You can still study with friends.',
        unavailablePreferenceHelp:
          'AI is off on this computer. Your saved preference is kept; you can still turn it off.',
        help: "The AI checks whether you're on task during a session. It's off by default, and you can download, choose and benchmark a model before you turn it on.",
        // Privacy statements, so they stay in view under the switch.
        noChecksNote: 'No camera or screen checks are running.',
        asksForAccessNote:
          'StudyVis asks for screen access when you turn AI on.',
        ariaLabel: 'Enable AI features',
        loadingToast:
          'Model settings are still loading. Try again in a moment.',
        modelErrorToast:
          "Couldn't read your model settings. Reopen Settings and try again.",
        pickModelFirstToast:
          'Download and choose a model before turning AI on.',
        benchmarkBusyToast:
          'Wait for the current model setup or benchmark to finish before turning AI on.',
      },
      benchmarkWarning: {
        title: 'Benchmark this model first?',
        fallbackModelName: 'Your selected model',
        description: (displayName: string, fallbackSec: number) =>
          `${displayName} can run without a benchmark. Until you measure it, StudyVis uses a ${fallbackSec}-second sampling interval, allows extra time for each result, and has nothing to call a check slow against — it will still space checks out if one freezes the app.`,
        recommendation:
          'Benchmarking is recommended for timing tuned to this computer, but it is not required.',
        // The same facts as `description` and `recommendation`, side by side.
        // Settings has the room for them; the browser companion shows the prose.
        without: {
          label: 'Without a benchmark',
          detail: (displayName: string, fallbackSec: number) =>
            `${displayName} looks every ${fallbackSec} seconds and gets extra time for each result. StudyVis can't tell when a check is slow, but it still spaces checks out if one freezes the app.`,
        },
        withOne: {
          label: 'With one',
          detail:
            "Timing is tuned to this computer. It's recommended, but not required.",
        },
        keepOffCta: 'Keep AI off',
        benchmarkFirstCta: 'Benchmark first',
        enableAnywayCta: 'Turn on anyway',
      },
      sampleInterval: {
        label: 'Look every',
        value: (seconds: number) => `${seconds} s`,
        helpMeasured: (measuredFloor: number, max: number) =>
          `How often the AI looks at you and your screen. ${measuredFloor} seconds is the fastest this computer measured, and you can slow it down to ${max}. It takes effect on the next check.`,
        helpDefault: (fallbackFloor: number, max: number) =>
          `How often the AI looks at you and your screen. Until you benchmark the model the fastest is ${fallbackFloor} seconds, and you can slow it down to ${max}. It takes effect on the next check.`,
        ariaLabel: 'Sample interval (seconds)',
      },
      checks: (count: number) => (count === 1 ? '1 check' : `${count} checks`),
      warnAfter: {
        label: 'Warn me after',
        help: 'You get a private warning after this many off-task checks in a row. Only you see it.',
        ariaLabel: 'Warning after N off-task samples',
      },
      alertAfter: {
        label: 'Alert friends after',
        help: 'Your friends see you flagged after this many off-task checks in a row. It always stays above your own warning.',
        ariaLabel: 'Alert peers after N off-task samples',
      },
      // A3 — off-task sensitivity. The slider is the on-topic-confidence floor
      // an off-task call must clear to be SKIPPED, so higher = more off-task
      // calls survive the gate and count = more flags. Copy below reads in that
      // (correct) direction; the code gate lives in scoreMachine.step().
      confidenceFloor: {
        label: 'Off-task sensitivity',
        value: (percent: number) => `${percent}%`,
        help: 'Higher counts more of the AI’s off-task calls, so you get more flags. Lower skips the calls it half-doubts, so there are fewer false alarms. A skipped check is never held against you.',
        ariaLabel: 'Off-task sensitivity',
      },
      // D5/V3-P4 — captureDisplays. Note: sharpened to match the V3-P4
      // contract: "All displays" prompts the OS share picker once per
      // monitor at session start; switching primary→all mid-session takes
      // effect on the next session (the no-mid-session-prompt invariant).
      captureDisplays: {
        label: 'Capture displays',
        note: 'All displays sends every monitor to the AI on this computer as one image. Friends never see your screen.',
        help: "Your computer's share picker opens once for each monitor when a session starts. A change here applies from the next session.",
        ariaLabel: 'Capture displays',
        options: {
          primary: 'Primary only',
          all: 'All displays',
        },
      },
      // #236 — the per-check journal that feeds the post-session write-up. ON
      // by default: it records only text the model already produced about a
      // session the user asked it to watch, it stays on this device, and
      // without it the report has nothing to narrate.
      sessionTimeline: {
        label: 'Write up my sessions',
        note: 'Saves what the AI reports seeing during a session to a file on this device. It never leaves this device, and no images are saved.',
        help: 'Your session report gets a minute-by-minute account of what you did.',
        ariaLabel: 'Write up my sessions',
      },
      diagnostics: {
        label: 'Mirror AI diagnostics to console',
        note: 'Details of each check are always saved to the diagnostic log on this device.',
        help: 'Shows the same details in the developer console. This is the same setting as Advanced → Developer console.',
        ariaLabel: 'Mirror AI diagnostics to the developer console',
      },
      hfToken: {
        label: 'Hugging Face token',
        note: "Stored in your computer's keychain. Forgetting it doesn't delete models you've already downloaded.",
        help: "It's for models that need your Hugging Face account. None of the current ones do, so it's kept for models a future update may add.",
        forgetCta: 'Forget',
        savedToast: 'Token saved to your keychain.',
        saveErrorPrefix: "Couldn't save the token: ",
        removedToast: 'Hugging Face token removed.',
        removeErrorPrefix: "Couldn't remove the token: ",
      },
      sidecar: {
        label: 'AI model crashed',
        help: 'Restart it to go on with focus checks. You can keep studying with friends without it.',
        helpLastError: (lastError: string) => `Last error: ${lastError}`,
        helpExhausted: 'The AI tried to restart a few times and gave up.',
        restartCta: 'Restart',
        restartedToast: 'AI model restarting.',
        restartErrorFallback: "Couldn't restart the model.",
        pickModelFirstToast: 'Pick a model first.',
        enableAiFirstToast: 'Enable AI features before restarting the model.',
      },
      // I73 — the llama.cpp engine row + auto-install toggle.
      engine: {
        label: 'AI engine',
        help: "It runs the model on this computer. Reinstall it if AI won't start or can't find your GPU.",
        helpLockedDuringSession:
          "You can't reinstall it while AI is running in a session. Turn AI off or wait until the session ends.",
        progressAriaLabel: 'AI engine download progress',
        helpBundled: (version: string) =>
          `llama.cpp ${version} — included with this build.`,
        helpManaged: (version: string) =>
          `llama.cpp ${version} — downloaded automatically.`,
        helpMissingAuto:
          "Not installed yet. It'll download automatically when AI starts.",
        helpMissingManual: 'Not installed.',
        helpUnsupported: 'No prebuilt engine for this computer yet.',
        helpMacosVersion:
          'Local AI requires macOS 14 or later. You can still study with friends without AI.',
        helpInstallError: (error: string) => `Couldn't install: ${error}`,
        helpDownloading: (received: string, total: string) =>
          `Downloading the engine — ${received} of ${total}.`,
        helpDownloadingIndeterminate: (received: string) =>
          `Downloading the engine — ${received} so far.`,
        helpVerifying: 'Checking the download.',
        helpExtracting: 'Unpacking the engine.',
        installCta: 'Install now',
        reinstallCta: 'Reinstall',
        installedToast: 'AI engine installed.',
        installErrorFallback: "Couldn't install the AI engine.",
        installAria: 'Install the AI engine',
        auto: {
          label: 'Install engine automatically',
          note: 'Downloads from GitHub, checked against a pinned checksum. The size varies by platform.',
          help: "Fetches the pinned llama.cpp engine if it's ever missing when AI starts.",
          ariaLabel: 'Install engine automatically',
        },
      },
      hardware: {
        label: 'AI hardware',
        ariaLabel: (current: string) => `AI compute hardware: ${current}`,
        auto: 'Automatic (recommended)',
        cpu: 'CPU',
        unavailableOption: (deviceId: string) => `Unavailable: ${deviceId}`,
        help: 'Where the AI runs on this computer. Automatic uses your GPU when it can. If you change this, your benchmarks go out of date.',
        saveError:
          "Couldn't save that hardware choice. Your previous choice is still active.",
        detectionFailed:
          'Hardware detection failed. Automatic and CPU still work. Reinstall the AI engine if this keeps happening.',
        engineMissing:
          'Install the AI engine to find GPUs. Automatic and CPU always work.',
        selectedUnavailable:
          "That accelerator isn't available right now. StudyVis keeps your choice instead of quietly switching hardware.",
        noneFound: 'No GPU found, so Automatic uses the CPU.',
      },
      permissions: {
        grantedToast: 'Screen recording granted.',
        requestErrorFallback: "Couldn't request access.",
        // D5 — onboarding/first-session prompt before screen access exists.
        pickModelFirstBody:
          'Pick and download a model now. StudyVis asks for screen access when AI is on — your OS recording indicator will stay lit for the whole session.',
      },
    },

    network: {
      heading: 'Network',
      backup: {
        label: 'Backup relay',
        help: "Gives your calls another way through when a direct connection fails. It's optional: link GitHub or Google to this StudyVis profile, then wait for approval.",
        // In view beside the sign-in buttons, where the choice is made.
        linkNote:
          'Links the account to this StudyVis profile. Your friends, history and private keys stay on this device.',
        accountLabel: 'Relay account',
        linkedHelp:
          'This account is linked to your StudyVis profile. Your friends, history and private keys stay on this device.',
        enabled: 'Enable the backup relay for this profile',
        github: 'Sign in with GitHub (recommended)',
        githubCta: 'GitHub (recommended)',
        google: 'Sign in with Google',
        googleCta: 'Google',
        disabled:
          'Off. Direct connections and your own TURN server still work.',
        checking: 'Checking relay access…',
        waiting: 'Finish signing in through your browser.',
        confirmHelp:
          'Confirm that this is your account before linking it to your existing StudyVis profile.',
        confirm: 'Link this account',
        cancel: 'Cancel sign-in',
        pending: 'Account linked. Relay access is waiting for approval.',
        approved: 'Account approved for relay access.',
        signInHelp: 'Choose GitHub or Google to request backup relay access.',
        accountId: 'Relay account ID',
        ready:
          'Approved. Direct connections are preferred; the relay is a backup.',
        freeOnly:
          'The relay is unavailable until its free-only limit is confirmed. You can still link an account.',
        unavailable:
          'Sign-in is not available yet. Direct connections still work.',
        error: "Couldn't contact the backup relay. Try again.",
        conflict:
          'This account or provider is already linked. Unlink the existing account from its original StudyVis profile before linking a different one. Profiles are never merged automatically.',
        rateLimited: 'Too many relay requests. Try again later.',
        retry: 'Check access again',
        unlink: 'Unlink account',
        unlinkHelp:
          'Unlinking stops new relay credentials. Existing credentials may work until they expire. Your StudyVis profile stays on this device.',
        never: 'Off, because “Use a TURN relay” is set to Never.',
        identityRequired:
          'Set up or restore your StudyVis profile before linking an account.',
      },
      about: {
        label: 'How you connect',
        value: 'End-to-end encrypted',
        // F8 — STUN-only by default. No TURN relay ships, so the old "a relay
        // passes the traffic along" promise was untrue on a fresh install. Be
        // honest: direct only, unless YOU add a TURN server (F3, below).
        help: 'StudyVis connects you to friends directly. If a strict network, such as a corporate firewall or locked-down Wi-Fi, blocks that, add your own TURN relay below. Traffic stays end-to-end encrypted either way.',
      },
      preference: {
        label: 'Use a TURN relay',
        // F8 — the help no longer claims a relay that doesn't exist. The
        // preference only does anything once a TURN server is configured (F3);
        // with none, every option is STUN-only.
        help: 'Decides when your calls go through a relay. When needed tries a direct connection first. Always uses the relay, and Never keeps every call direct. With no relay set up below, every choice is direct.',
        ariaLabel: 'TURN preference',
        options: {
          auto: 'When needed',
          always: 'Always',
          never: 'Never',
        },
      },
      // F2 — connection-diagnostics panel (per-relay live status).
      diagnostics: {
        label: 'Signaling relays',
        help: 'StudyVis finds your friends through these relays.',
        privacy: 'A live reading on this computer. Nothing is sent anywhere.',
        summary: (connected: number, total: number) =>
          `${connected} of ${total} connected`,
        statusHeading: 'Status',
        empty: 'No relay connections yet. They open a moment after launch.',
        // #47 C3 — two transports, labelled so a Nostr-blocked/MQTT-working
        // network reads honestly. Since #47 C1 the MQTT brokers back
        // presence, invites, and pairing alongside the Nostr relays, so
        // these sockets are open from launch — the old '(used while
        // pairing)' qualifier misdescribed what the user was looking at.
        transport: {
          nostr: 'Nostr relays',
          mqtt: 'MQTT brokers',
        },
        status: {
          connected: 'Connected',
          connecting: 'Connecting…',
          down: 'Not connected',
        },
        // Screen-reader summary of the per-relay dot (color is never the only
        // signal — the text label above carries the same meaning visually).
        dotAriaLabel: (url: string, status: string) => `${url}: ${status}`,
      },
      // F3 — Advanced disclosure for user-supplied relay URLs + one TURN server.
      advanced: {
        toggleLabel: 'Your own relays',
        toggleHelp:
          'Adds your own Nostr relays and a TURN server. Most people never need these. Leave them empty to use the built-in defaults.',
        relays: {
          label: 'Custom signaling relays',
          help: 'Adds these to the built-in relays, one wss:// URL per line. Adding your own never cuts you off from friends on the defaults. Leave it empty to use just the defaults.',
          note: 'Restart StudyVis to apply a change.',
          placeholder: 'wss://relay.example.com',
          ariaLabel: 'Custom signaling relay URLs, one per line',
          invalid:
            'Each line must be a wss:// URL. Lines that aren’t were ignored.',
        },
        turn: {
          label: 'TURN server',
          help: 'A TURN relay can get you through strict firewalls and NATs. Self-host coturn, or use a provider. All three fields are required. Invites, presence and sessions use it once both devices have reopened StudyVis.',
          note: 'After a change, fully quit and reopen StudyVis on both devices.',
          urlLabel: 'TURN URL',
          urlPlaceholder: 'turn:turn.example.com:3478',
          urlAriaLabel: 'TURN server URL',
          usernameLabel: 'Username',
          usernameAriaLabel: 'TURN username',
          credentialLabel: 'Password',
          credentialAriaLabel: 'TURN password',
          invalidUrl: 'TURN URL must start with turn: or turns:',
          active: 'TURN server saved.',
          disabled:
            'TURN server saved, but off: “Use a TURN relay” is set to Never.',
          // #47 C5 — reachability probe: a throwaway relay-only
          // RTCPeerConnection against the user's own server, so a typo'd
          // credential is distinguishable from a network problem before a
          // session depends on it.
          test: {
            label: 'Connection test',
            help: 'Checks that this computer can reach your TURN server. Fill in all three fields first.',
            cta: 'Test',
            testing: `Testing${'…'}`,
            ariaLabel: 'Test the TURN server connection',
            success: (seconds: string) =>
              `Relay candidate gathered in ${seconds}s. This device can reach your TURN server; a session with your friend still needs to connect.`,
            timeout:
              'No relay candidate within 10 seconds. Check the URL and that the server is reachable from this network.',
            noRelay:
              'The server answered but allocated no relay — this usually means the username or password is wrong.',
            errorFallback: "Couldn't run the test on this device.",
          },
        },
      },
    },

    advanced: {
      heading: 'Advanced',
      dataHeading: 'Data and logs',
      autostart: {
        label: 'Launch at login',
        help: 'Starts StudyVis when you log in. It stays in the tray to receive invites.',
        ariaLabel: 'Launch StudyVis at login',
      },
      autostartUnavailable:
        'This only works in the packaged app, not the dev build.',
      autostartError: (message: string) => `Autostart error: ${message}`,
      debugLog: {
        label: 'Developer console',
        help: 'Copies info and debug records to the developer console too. The local log always has the full detail. This stays on across launches.',
        ariaLabel: 'Mirror verbose diagnostics to the developer console',
      },
      dataFolder: {
        label: 'Data folder',
        help: 'Opens the folder that holds your local database and identity record.',
        openCta: 'Open',
        errorFallback: "Couldn't open the data folder.",
      },
      shareLog: {
        label: 'Diagnostics',
        help: 'Logs to share when something goes wrong. Download saves a ZIP of recent StudyVis and local AI engine logs. Copy takes a short app summary, and Open log shows the folder.',
        note: 'Nothing is uploaded. Review the files and choose what to share.',
        downloadCta: 'Download',
        copyCta: 'Copy',
        copyAriaLabel: 'Copy diagnostics',
        revealCta: 'Open log',
        copiedToast: 'Diagnostics copied to the clipboard.',
        copyError: "Couldn't copy the diagnostics.",
        revealError: "Couldn't open the log file.",
        summary: (v: {
          version: string
          os: string
          arch: string
          webview: string
          display: string
          logPath: string
          aiLogPath: string
          logTail: string
        }) =>
          `StudyVis ${v.version}\nOS: ${v.os} (${v.arch})\nWebview: ${v.webview}\nDisplay: ${v.display}\nLog: ${v.logPath}\nAI log: ${v.aiLogPath}\n\nRecent log:\n${v.logTail}`,
      },
      replayOnboarding: {
        label: 'Replay onboarding',
        help: 'Shows the welcome, permissions and tutorial screens again on the next launch. Your identity and friends are kept.',
        replayCta: 'Replay',
        scheduledToast: 'Onboarding will play on the next launch.',
      },
      // R4 — destructive "Clear all history" with a stronger confirm than the
      // per-session delete. Wipes every session row and all audit events;
      // identity and friends are untouched (different tables / the keychain).
      clearHistory: {
        cleanupIncomplete:
          'History was removed, but some local check logs could not be deleted. Check folder access, then try Clear history again.',
        retryCleanup: 'Retry cleanup',
        label: 'Session history',
        help: 'Permanently deletes every past session and its focus history from this device. Your identity and friends are kept.',
        clearCta: 'Clear history',
        confirmTitle: 'Clear all session history?',
        confirmBody:
          'This permanently deletes every past session and all focus history on this device. Your identity and friends are kept. This cannot be undone.',
        confirmCta: 'Clear everything',
        cancelCta: 'Cancel',
        clearedToast: 'Session history cleared.',
        errorFallback: "Couldn't clear your history.",
      },
    },

    about: {
      heading: 'About',
      app: {
        label: 'StudyVis',
        help: "A peer-to-peer study app for friends. It's local-first, with no backend.",
        version: (version: string) => `Version ${version}`,
      },
      updatesHeading: 'Updates',
      copyright: {
        label: 'Copyright',
        line: (year: number) => `© ${year} scotej. All rights reserved.`,
      },
      releases: {
        label: 'Release notes',
        help: 'Opens the notes for every version in your browser. The installers are there too, if you ever need one by hand.',
        openCta: 'Open',
        errorFallback: "Couldn't open the Releases page.",
      },
      // X6 — auto-update replaces X4's opt-in tag check. ON by default (the
      // widened PLAN §3 carve-out); off means zero outbound, same guarantee
      // the X4 toggle used to carry.
      autoUpdate: {
        label: 'Automatic updates',
        help: 'Keeps StudyVis up to date by itself. It checks GitHub for new releases, downloads them in the background and installs them when you restart.',
        note: 'It sends no data about you. Turn this off and nothing goes out.',
        ariaLabel: 'Automatic updates',
      },
    },
  },

  stats: {
    heading: 'Stats',
    disclaimer:
      'Computed on this device from your local session history. Nothing is sent anywhere.',
    loadErrorFallback: "Couldn't load your stats.",
    empty:
      'No stats yet. Study with a friend for at least a few minutes and your history will show up here.',
    loadingAriaLabel: 'Loading stats',
    streak: {
      label: 'Current streak',
      unit: (n: number) => (n === 1 ? 'day' : 'days'),
      help: (minMinutes: number) =>
        `Days in a row with a session of at least ${minMinutes} minutes. Today counts once you've had one that long.`,
    },
    longestStreak: {
      label: 'Longest streak',
      help: 'Your best run of days in a row, over your whole history.',
    },
    timeStudied: {
      label: 'Time studied',
      hours: (n: number) => (n === 1 ? 'hour' : 'hours'),
      minutes: 'min',
      help: 'Time spent in sessions over the last year, the same one the squares show.',
    },
    avgScore: {
      label: 'Average score',
      unit: '/ 100',
      // In view whatever the cursor is on: it says why there is no number.
      noScores: 'No scored sessions yet',
      helpNoScores:
        'The average of your focus scores. Turn on AI focus detection to get a score for each session.',
      help: (scoredSessions: number) =>
        `The average focus score of ${scoredSessions} ${
          scoredSessions === 1 ? 'session' : 'sessions'
        } the AI scored.`,
      // R6 — when only a small share of sessions are AI-scored, the average
      // over-reads. Surface the denominator prominently ("from 2 of 40
      // sessions") so the number is read honestly.
      coverage: (scored: number, total: number) =>
        `From ${scored} of ${total} ${total === 1 ? 'session' : 'sessions'}`,
    },
    studyMinutes: {
      heading: 'Study minutes · last 30 days',
      help: 'One bar for each day. Point at a bar for its minutes.',
      minutes: (n: number) => `${n} ${n === 1 ? 'minute' : 'minutes'}`,
    },
    heatmap: {
      heading: 'Your year of studying',
      help: 'One square for each day. The stronger the color, the longer you studied.',
      studied: (daysStudied: number, days: number) =>
        `Studied ${daysStudied} of the last ${days} days`,
      // Read out as the whole grid's alt text: the title row repeats it in
      // plain text, so nothing here is carried by colour alone.
      ariaLabel: (daysStudied: number, days: number) =>
        `Study heatmap: ${daysStudied} of the last ${days} days studied`,
      empty: 'Nothing on the calendar yet. Your first session fills a square.',
      cell: (day: string, minutes: number) =>
        `${day}: ${minutes === 0 ? 'no study' : `${minutes} min`}.`,
      legend: {
        // Level 0 is "no study"; 1–4 read as the minute band they stand for.
        level: (from: number, to: number | null) =>
          to === null ? `${from}+ min` : `${from}–${to} min`,
        none: 'No study',
      },
      // Three of the seven rows carry a name — enough to orient, few enough
      // to stay legible against 10px rows.
      weekdays: {
        monday: 'Mon',
        wednesday: 'Wed',
        friday: 'Fri',
      },
    },
    partners: {
      heading: 'Top study partners',
      help: 'Sessions you were both in, over your whole history.',
      columns: { name: 'Friend', sessions: 'Sessions' },
      empty:
        'No study partners yet. Solo sessions still count toward your streak.',
    },
    export: {
      label: 'Your history',
      help: 'Saves your totals, the last 30 days and your study partners as a spreadsheet file.',
      cta: 'Export CSV',
      ariaLabel: 'Export stats as a CSV file',
      filterName: 'CSV',
      savedToast: 'Stats exported.',
      errorToast: "Couldn't export your stats.",
    },
    insights: {
      heading: 'Focus insights',
      // No subheading: the pane-level stats.disclaimer carries the on-device
      // privacy note and trend.help scopes the data to AI-scored sessions.
      noDistractions: 'No distractions recorded yet. Nice work.',
      empty:
        'No focus insights yet. Study a few sessions with AI focus detection on and patterns will show up here.',
      timing: {
        heading: 'When distractions happen',
        help: 'Across all your sessions, grouped by how far into a session each distraction landed.',
        empty: 'No distractions to place on a timeline yet. Nice work.',
        buckets: {
          early: 'First 15 min',
          mid: '15–45 min',
          late: 'After 45 min',
        },
        columns: { when: 'Into the session', count: 'Distractions' },
      },
      reasons: {
        heading: 'Recurring distractions',
        help: 'The same reasons, counted over every session, not just the last one.',
        columns: { what: 'Distraction', times: 'Times' },
        empty: 'No recurring distractions yet. Nice work.',
      },
      trend: {
        heading: 'Focus over time',
        help: 'Focused time in each session the AI scored, oldest to newest.',
        empty: 'Finish a couple of AI-scored sessions to see your trend.',
        point: (pct: number) => `${pct}% focused`,
      },
    },
  },

  ai: {
    picker: {
      unavailableReason:
        'Moondream 2 is unavailable for AI checks in this version of StudyVis. Your downloaded files and previous session data are kept. Choose another model to use AI.',
      unavailableLabel: 'Unavailable',
      unavailableSelectionLocked:
        'Turn AI off before choosing another model. You can remove this unavailable model without changing your AI setting.',
      previouslySelected: 'Previously selected',
      historicalBenchmark:
        'Previous timing measurement; this model is unavailable.',
      interruptedKept:
        'Your partial download is kept until you choose to remove it.',
      ariaLabel: 'Vision model picker',
      heading: 'Pick a vision model',
      // Settings is reachable mid-session (#47 B2); the mutating picker
      // actions share the live sample loop's sidecar, so they stay locked
      // until the session ends.
      lockedDuringSession:
        'Model changes are locked while AI is running in this session. Turn AI off or wait until the session ends.',
      // I73 — the benchmark needs the engine; the bare sentinel would
      // otherwise print on the card.
      engineMissing: 'Install the AI engine first (see the AI engine row).',
      // Shown when a persisted benchmark predates the current inference
      // engine (INFERENCE_ENGINE_FINGERPRINT) — e.g. CPU-era numbers after
      // the Metal-offload update.
      staleBenchmark:
        'Measured on an older StudyVis — re-run the benchmark for current numbers.',
      // A download that resolves mid-session must not chain into the
      // benchmark (it would stop the live sample loop's sidecar).
      benchmarkEngineChanged:
        'The AI engine changed during this benchmark. Try benchmarking again with AI off.',
      benchmarkBusy:
        'Another model benchmark is running. Wait for it to finish, then try again.',
      benchmarkWhileAiEnabled:
        'Turn AI off before benchmarking. This keeps the benchmark from sharing the model process with live focus checks.',
      modelChangesWhileAiRunning:
        'Turn AI off or wait until the session ends before changing models.',
      pills: {
        gated: 'Gated',
        installed: 'Installed',
        active: 'In use',
        incomplete: 'Incomplete',
        recommended: 'Recommended',
      },
      // Quant-variant selector on rows that offer the same model at
      // several quantization levels (currently Gemma 3 4B). It shows one
      // level at a time, so the row says when another one is on disk.
      quantPicker: {
        ariaLabel: (model: string) => `${model} quantization`,
        alsoInstalled: (quants: string) => `Also installed: ${quants}.`,
        otherInUse: (quant: string) => `In use: ${quant}.`,
      },
      dataLabels: {
        download: 'Download',
        ram: 'RAM',
        speed: 'Each check',
      },
      speedValue: (p95Sec: number) => `${p95Sec.toFixed(1)} s`,
      notMeasured: 'Not measured',
      // The dialogue box's second line for a model.
      technicalDetail: (quant: string, license: string) =>
        `Quantization: ${quant}. License: ${license}.`,
      downloadProgressAriaLabel: (name: string) => `${name} download progress`,
      benchmarkProgressAriaLabel: (name: string) =>
        `${name} benchmark progress`,
      cancelCta: 'Cancel',
      useModelCta: 'Use model',
      benchmarkCta: 'Benchmark',
      reBenchmarkCta: 'Re-benchmark',
      reDownloadCta: 'Re-download',
      downloadCta: 'Download',
      // A4 — shown when a partial download is known on disk; the backend
      // resumes from where it stopped via an HTTP Range request.
      resumeCta: 'Resume download',
      resumeNote: (received: string) =>
        `Picks up from where it stopped (${received} downloaded).`,
      removeAriaLabel: (name: string) => `Remove ${name}`,
      notBenchmarked:
        'Not benchmarked. You can still use this model; StudyVis will use safe default timing.',
      speedSummary: (p95Sec: number) =>
        `Speed on your machine: ${p95Sec.toFixed(1)} seconds per check`,
      phases: {
        idle: '',
        starting: `Starting${ELLIPSIS}`,
        downloadingModel: `Downloading model${ELLIPSIS}`,
        downloadingProjector: `Downloading projector${ELLIPSIS}`,
        verifying: `Verifying SHA-256${ELLIPSIS}`,
        loading: `Loading model into memory${ELLIPSIS}`,
        preparingBenchmark: `Preparing benchmark image${ELLIPSIS}`,
        runningSample: (i: number, n: number) =>
          `Running sample ${i} / ${n}${ELLIPSIS}`,
        benchmarking: `Benchmarking${ELLIPSIS}`,
        removing: `Removing model${ELLIPSIS}`,
        cancelling: `Cancelling${ELLIPSIS}`,
        failedFallback: 'Something went wrong.',
      },
      readyToast: (displayName: string, p95Sec: number) =>
        `${displayName} ready. Speed on your machine: ${p95Sec.toFixed(1)} s/check.`,
      installedAndSelectedToast: (displayName: string) =>
        `${displayName} installed and selected. Benchmark it for timing tuned to this computer.`,
      installedToast: (displayName: string) =>
        `${displayName} installed. Choose Use model when you're ready.`,
      retrySaveCta: 'Retry saving',
      loadStateError: (error: string) =>
        `Couldn't check your saved model setup. Retry after restoring file access. ${error}`,
      cacheRestoreFailed:
        'The previous model setup could not be restored in memory. Retry saving before closing StudyVis.',
      unsavedState: (error: string) =>
        `Couldn't save model setup. Your changes may be lost when StudyVis closes. ${error}`,
      saveStateError: (error: string) => `Couldn't save model setup: ${error}`,
      selectedToast: (displayName: string) => `${displayName} is now in use.`,
      selectUnbenchmarkedTurnAiOff:
        'Turn AI off before choosing an unbenchmarked model. You can turn it back on and choose whether to benchmark first.',
      removeActiveTurnAiOff:
        'Turn AI off before removing the model currently in use.',
      selectErrorToast: (displayName: string, message: string) =>
        `Couldn't use ${displayName}: ${message}`,
      removedToast: (displayName: string) => `Removed ${displayName}.`,
      removeErrorToast: (displayName: string, message: string) =>
        `Couldn't remove ${displayName}: ${message}`,
      hfRejectedDetailed: (status: number, repoSlug: string) =>
        `Hugging Face rejected the download (HTTP ${status}). Accept the terms at huggingface.co/${repoSlug} and paste a valid token.`,
      hfRejected: (status: number) =>
        `Hugging Face rejected the download (HTTP ${status}).`,
      headBadUrl: (url: string, status: number) =>
        `HEAD ${url} returned HTTP ${status}. The model manifest may be stale.`,
      sizeMismatch: (got: number, kind: string, want: number) =>
        `Server reported ${got} bytes for ${kind} but the manifest expects ${want}. The model manifest may be stale.`,
    },
    tokenPaste: {
      heading: 'Paste your Hugging Face access token',
      // Split around the two URL fragments so the component can render
      // them in font-mono while keeping the sentence body here.
      bodyBeforeRepo: 'This model is gated. Accept the terms at ',
      bodyAfterRepo: ' first, then paste a read-scope token from ',
      bodyTokensUrl: 'huggingface.co/settings/tokens',
      bodyAfterTokensUrl:
        '. Your token is stored in the OS keychain, never sent anywhere.',
      placeholder: 'hf_xxxxxxxxxxxxxxxxxxxxxxxxx',
      saveCta: 'Save',
      forgetCta: 'Forget',
      forgetAriaLabel: 'Forget saved Hugging Face token',
    },
    guide: {
      heading: 'What model should I pick?',
      rowHelp:
        'Compare every model side by side. Smaller ones run faster and use less RAM, and bigger ones catch subtler off-task behavior.',
      openCta: 'Compare models',
      closeCta: 'Hide table',
      body: "Smaller models run faster and use less RAM but describe the screen in less detail. Bigger models catch subtler off-task behavior. Benchmarking is optional but recommended: it measures your speed, and tunes the timing to this computer. A dash is a model you haven't measured yet.",
      tableHeaders: {
        tier: 'Tier',
        model: 'Model',
        download: 'Download',
        ram: 'RAM',
        license: 'License',
        yourSpeed: 'Your speed',
      },
      measured: (p95Sec: number) => `${p95Sec.toFixed(1)} s / check (p95)`,
      footer:
        "The AI runs on your machine. Your camera and screen stay here. Friends see a flag and the AI's short reason, never a picture.",
    },
    dialog: {
      header: 'Ask the AI',
      hintKey: 'Esc',
      hintAction: 'to close',
      idle: 'Ask for a break, change your topic or ask a question.',
      // The word over a verdict on a break, so that yes and no don't differ by
      // color alone. The reason under it already says "Approved". The browser
      // companion reports a failed request as denied, so "no" has to fit both.
      approvedLabel: 'Take your break',
      deniedLabel: 'Not this time',
      ariaLabel: 'Ask the AI',
      defaultPlaceholder: `Ask the AI${ELLIPSIS}`,
      disabledPlaceholder: `Thinking${ELLIPSIS}`,
      contextMissing: "Session context isn't loaded yet. Give it a moment.",
      breakNeedsApp:
        'Break requests need the dialog to be running inside the app.',
      timeout: 'No response from the session. Try again.',
      timeoutFallback: "Couldn't reach the session.",
      catchFallback: "That didn't go through. Try again?",
      closedReason: 'Dialog closed before a verdict arrived.',
      sessionNotReady: "The session isn't ready yet. Give it a moment.",
      unexpectedError: 'Something went wrong. Try again?',
    },
    agent: {
      sidecarOff: "AI isn't ready yet. Check Settings → AI, then try again.",
      timeout: 'The assistant took too long.',
      httpStatus: (status: number) => `The assistant returned HTTP ${status}.`,
      parseFallback: "I didn't catch that. Say it another way?",
      topicUpdated: (topic: string) => `Topic updated to ${topic}.`,
      considering: (minutes: number) => `Considering a ${minutes}-min break.`,
      noReply: '(no reply)',
    },
    // Break-rule verdict reasons. These render inside an AiResponseBubble
    // after an icon, as standalone sentences — cap + period per §14.
    // Existing unit-test matchers (`/at least/`, `/capped/`, `/25 minutes/`,
    // MAX_BREAKS_PER_SESSION digit) still pass.
    breakReasons: {
      alreadyOnBreak: "You're already on a break.",
      quotaExceeded: (max: number) =>
        `You've already taken ${max} breaks this session.`,
      cooldown: (remainingMin: number) =>
        `Your last break was under 25 minutes ago. Try again in ${remainingMin} min.`,
      tooShort: (minSec: number) =>
        `Breaks need to be at least ${minSec} seconds.`,
      aiDeniedFallback: 'The assistant recommended against it.',
      approvedCapped: (display: string, maxMin: number) =>
        `Approved · ${display} (capped to the ${maxMin}-min max).`,
      approved: (display: string) => `Approved · ${display}.`,
    },
  },

  permissions: {
    screenCapture: {
      title: 'Allow screen recording',
      body: (isMac: boolean) =>
        `StudyVis needs to capture a still image of your screen so the on-device AI can check that your study session stays on topic. Screen frames never leave this ${
          isMac ? 'Mac' : 'computer'
        }.`,
      // D5 — canonical indicator note (matches settings.ai.screenIndicatorNote
      // content but in a shorter form for the overlay).
      indicatorNote:
        "Heads-up: your OS screen-recording indicator stays on for the whole session. That's expected — it turns off when you leave.",
      stepsMac: [
        'Click **Open Settings** below. On macOS, screen-recording access is granted or revoked only there.',
        'Toggle **StudyVis** on under **Screen Recording**.',
        'macOS may ask you to quit and reopen StudyVis. Do that, then come back and click **Try again**.',
      ] as const,
      stepsOther: [
        'When the screen-share picker appears, choose the display or window you want the AI to inspect.',
        'Click **Share** to allow the on-device AI to read the frame.',
        'If the prompt was dismissed, click **Try again** below.',
      ] as const,
      cancelCta: 'Not now',
      openSettingsCta: 'Open Settings',
      tryAgainCta: 'Try again',
      openSettingsErrorFallback: "Couldn't open System Settings.",
    },
  },

  keybindings: {
    actionLabels: {
      'mic-toggle': 'Always-on microphone',
      'ptt-friends': 'Push to talk',
      'ptt-ai': 'Talk to AI',
    },
    actionLabelsLower: {
      'mic-toggle': 'always-on microphone',
      'ptt-friends': 'push to talk',
      'ptt-ai': 'talk to AI',
    },
    capture: {
      pressKey: `Press a key${ELLIPSIS}`,
      rebind: 'Rebind',
      help: 'Press a combo, or Esc to cancel.',
      armAriaLabel: (actionLabel: string) =>
        `Press a combo for ${actionLabel}, or Escape to cancel`,
      rebindAriaLabel: (actionLabel: string) => `Rebind ${actionLabel}`,
    },
    conflicts: {
      modifierOnly: 'Press a key with the modifier, not just the modifier.',
      noModifier: 'Add Ctrl, Cmd, or Alt. A bare key would fire while typing.',
      selfConflict: (inline: string, otherActionLabel: string) =>
        `${inline} is already bound to ${otherActionLabel}. Pick another.`,
      reserved: (inline: string) =>
        `${inline} is reserved by the system. Pick another.`,
    },
  },

  chrome: {
    titleBar: {
      ariaLabel: 'Window titlebar',
      controlsAriaLabel: 'Window controls',
      wordmark: 'studyvis',
      buttons: {
        minimize: 'Minimize',
        restore: 'Restore',
        maximize: 'Maximize',
        close: 'Close',
      },
    },
    logoAriaLabel: 'studyvis',
  },

  notifications: {
    aiReply: {
      title: 'StudyVis AI',
      body: (text: string) => text.slice(0, 500),
    },
    sessionMessage: {
      title: 'StudyVis',
      body: (name: string, text: string) => `${name}: ${text}`,
    },
    directMessage: {
      title: 'StudyVis',
      body: (name: string, text: string) =>
        `${name} sent you a message: ${text}`,
    },
    image: {
      title: 'StudyVis',
      body: (name: string) => `${name} shared an image.`,
    },
    invite: {
      title: 'StudyVis',
      // Body comes from friends.inbox.inviteBody — sender-dependent.
    },
    // N2 — pomodoro work↔rest transition copy, both directions. §14 voice:
    // warm, brief, second person.
    pomodoro: {
      breakTitle: 'Time for a break',
      breakBody: 'Step away and rest your eyes for a bit.',
      workTitle: 'Back to work',
      workBody: 'Break over — settle back into your focus block.',
    },
    // N3 — "friend came online" copy. Body carries the friend's display name.
    friendOnline: {
      title: 'StudyVis',
      body: (name: string) => `${name} is now online`,
    },
  },

  // X6 — auto-update. The banner is the only place an update ever interrupts
  // you, and it only appears once the new version is already downloaded and
  // verified, so "Restart now" is instant. Nothing here fires mid-session.
  updater: {
    sessionStartBlocked:
      'StudyVis is installing an update. Wait for it to restart before starting a session.',
    banner: {
      ariaLabel: 'Update ready',
      title: (version: string) => `StudyVis ${version} is ready`,
      body: 'Downloaded and verified. Restart to finish — it takes a couple of seconds.',
      restartCta: 'Restart now',
      laterCta: 'Later',
      dismissAriaLabel: 'Dismiss until next launch',
      notesCta: 'Release notes',
      installing: 'Installing…',
      // Issue #77 — the app is running somewhere it can't swap its own bundle.
      blockedAriaLabel: 'Update available — a writable install is needed',
      blockedTitle: (version: string) => `StudyVis ${version} is available`,
      blockedBody:
        "StudyVis can't update itself from where it's running. Download the current installer; on macOS, move StudyVis into Applications, or on Linux, keep the AppImage in a writable folder such as ~/Applications. Open that installed copy and updates take care of themselves after that.",
      blockedDismissCta: 'Got it',
      blockedDismissAriaLabel: 'Dismiss until next launch',
    },
    settings: {
      // Mirrors the banner in Settings → About so the update is reachable
      // after the banner is dismissed.
      readyLabel: 'Update ready',
      readyRowHelp:
        'Restarts StudyVis into the new version. It takes a couple of seconds.',
      readyHelp: (version: string) =>
        `Version ${version} is downloaded and waiting. Restart to finish.`,
      blockedLabel: 'Update available',
      blockedHelp: (version: string) =>
        `Version ${version} is out, but StudyVis can't update itself from where it's running. Download the current installer; use Applications on macOS or a writable AppImage folder on Linux.`,
      downloadingLabel: 'Downloading update',
      downloadingNote: (version: string) => `Version ${version}`,
      downloadingHelp:
        'StudyVis is fetching the new version in the background. You can keep going.',
      checkingHelp: 'Checking for updates…',
      upToDateHelp: (version: string) => `You're on ${version}, the latest.`,
      // Label for the state-driven status row. The state itself is the note
      // under it, so it stays in view; this help explains the button.
      statusLabel: 'Check for updates',
      statusHelp:
        'Looks for a new version now, rather than waiting for the next check.',
      // Step-agnostic on purpose: a background check failure and a background
      // download failure both land in (error, null), and this row must not
      // name a step it can't distinguish.
      lastCheckFailedHelp:
        "The last update check didn't finish. Press Check now to retry.",
      // For idle before the first check (and the session-deferral reset) — no
      // claim of currency, and no false "not checked yet" (idle is also
      // reached after a check that ran).
      unknownHelp: 'Update status unknown. Press Check now.',
      checkCta: 'Check now',
      restartCta: 'Restart now',
      // Mid-session lock, mirroring strings.ai.picker.lockedDuringSession:
      // restarting into an update tears down the live mesh, so the affordance
      // is disabled with the reason stated (no info by color alone).
      lockedDuringSession: (version: string) =>
        `Version ${version} is downloaded and waiting — updating restarts StudyVis, so it unlocks after your session ends.`,
      checkLockedDuringSession:
        'Update checks pause during a session so the download stays off your call.',
    },
    errors: {
      // Surfaced only on a user-initiated check / restart. Background failures
      // stay silent — a flaky network shouldn't nag anyone mid-study.
      checkFailed: "Couldn't reach GitHub to check for updates.",
      downloadFailed:
        "Couldn't download the update. StudyVis will retry later.",
      // macOS: the app bundle has to be writable to swap itself out. Living in
      // a root-owned /Applications, or still running from the .dmg, both land
      // here.
      installFailed:
        "Couldn't install the update. Download the installer from the Releases page instead.",
    },
  },

  // A call: video, voice and shared screens, and nothing else. DESIGN-SYSTEM
  // §8.6.
  call: {
    heading: 'Calls',
    dialogueIdle:
      'Calls are for talking and sharing screens. There is no timer, no AI and nothing to save.',
    empty: 'Add a friend to start calling each other.',
    newCta: 'New call',
    callCta: 'Call',
    callAriaLabel: (name: string) => `Call ${name}`,
    availableDetail: 'Call them, or invite them to study from Friends.',
    lobby: {
      ariaLabel: 'Get ready for the call',
      title: 'Ready to join?',
      preview: 'Your camera',
      cameraStarting: 'Starting your camera…',
      cameraOff: 'Your camera is off',
      // The dialogue box: who is there, then what happens.
      newCall: 'This starts an empty call.',
      newCallDetail: 'You can add up to 3 friends once you are in.',
      callFriend: (name: string) => `This calls ${name}.`,
      callFriendDetail: 'They get an invite as soon as you start.',
      joinFriend: (name: string) => `${name} invited you to a call.`,
      // What the friend gets the moment you join.
      joinDetail: {
        both: 'They see and hear you as soon as you join.',
        camera: 'They see you as soon as you join. Your microphone is off.',
        mic: 'They hear you as soon as you join. Your camera is off.',
        neither: 'Your camera and microphone are off.',
      },
      startCta: 'Start call',
      joinCta: 'Join now',
      joining: 'Joining…',
      backCta: 'Back',
    },
    srHeading: 'Call',
    gridAriaLabel: 'People in the call',
    controlsAriaLabel: 'Call controls',
    // Constant names. aria-pressed says whether each one is on.
    mic: 'Microphone',
    camera: 'Camera',
    present: 'Present your screen',
    addPeople: 'Add people',
    leaveCta: 'Leave',
    withShortcut: (label: string, shortcut: string) => `${label} (${shortcut})`,
    micOff: 'Mic off',
    speaking: 'Speaking',
    // Read out when a shortcut changes it and the button isn't focused.
    micStatus: { on: 'Microphone on', off: 'Microphone off' },
    you: 'You',
    aloneTitle: "You're the only one here",
    aloneHost: 'Add friends to get the call going.',
    joiningTitle: 'Joining the call…',
    joiningBody: 'If this takes a while, the call may have ended.',
    leftTitle: 'Everyone else has left',
    leftBody: 'Leave when you are ready.',
    presenting: 'You are presenting your screen',
    presentingDetail: 'Everyone in the call can see it.',
    // Under a friend's screen, when both of you are presenting.
    alsoPresenting: 'You are presenting too',
    stopPresentingCta: 'Stop presenting',
    isPresenting: (name: string) => `${name} is presenting`,
    showScreen: (name: string) => `Show ${name}'s screen`,
    enterFullscreen: 'Full screen',
    exitFullscreen: 'Exit full screen',
    invite: {
      dialogTitle: 'Add people',
      dialogDescription:
        'Online friends can join this call right away. Up to 4 people fit in a call.',
      full: 'This call is full (4 people max).',
      emptyOnline: 'No friends online right now.',
      listAriaLabel: 'Online friends',
      rowCta: 'Add',
      sendingLabel: 'Sending…',
      invitedLabel: 'Invited',
      rowInviteAriaLabel: (name: string) => `Add ${name} to this call`,
      sendingAriaLabel: (name: string) => `Sending invite to ${name}`,
      invitedAriaLabel: (name: string) => `Invited ${name} to this call`,
    },
    inviteTimeout:
      "Couldn't deliver the invite yet. We'll retry if a direct connection forms while you stay in the call.",
    // `device` is one of `devices`, or both of them. The other one still works,
    // so these never say that nobody can see or hear you.
    devices: {
      camera: 'camera',
      mic: 'microphone',
      both: 'camera or microphone',
    },
    deviceErrors: {
      denied: {
        title: (device: string) => `StudyVis can't use your ${device}.`,
        body: 'Allow access in your system settings, then press the button again.',
      },
      notFound: {
        title: (device: string) => `No ${device} found.`,
        body: 'Connect one, then press the button again.',
      },
      inUse: {
        title: (device: string) => `Your ${device} is busy.`,
        body: 'Close the app that is using it, then press the button again.',
      },
      overconstrained: {
        title: (device: string) => `Your ${device} can't do what a call needs.`,
        body: 'Try a different one, then press the button again.',
      },
      generic: {
        title: (device: string) => `Your ${device} didn't start.`,
        body: 'Press the button to try again.',
      },
    },
    joinErrorFallback: "Couldn't join the call.",
    quitConfirm: {
      title: 'Leave the call and quit?',
      body: "You're in a call. Quitting takes you out of it, and anyone else can keep talking.",
    },
  },

  errors: {
    leaveSessionFirst: 'Leave the current session before joining another.',
    leaveCallFirst: 'Leave the call first.',
  },
} as const
